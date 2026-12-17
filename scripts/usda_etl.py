"""Stream verified local USDA CSV archives into deterministic offline catalog packs."""
import argparse
import collections
import csv
import gzip
import hashlib
import io
import json
import math
import pathlib
import re
import stat
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
REGISTRY = json.loads((ROOT / 'src/data/nutrient-registry.json').read_text())
ENERGY_ORDER = ['1008', '2048', '2047', '1062']
MAX_EXPANDED_BYTES = 2_500_000_000
MAX_RECORDS = 100_000


def json_bytes(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False).encode('utf-8')


def sha256(data):
    return hashlib.sha256(data).hexdigest()


class Archive:
    def __init__(self, path, max_bytes=MAX_EXPANDED_BYTES):
        self.path = pathlib.Path(path)
        self.zip = zipfile.ZipFile(path)
        self.tables = {}
        total = 0
        for item in self.zip.infolist():
            name = pathlib.PurePosixPath(item.filename)
            if name.is_absolute() or '..' in name.parts or '\\' in item.filename or '\x00' in item.filename:
                raise ValueError('Unsafe archive path')
            if stat.S_ISLNK(item.external_attr >> 16):
                raise ValueError('Archive symlink rejected')
            total += item.file_size
            if total > max_bytes or item.file_size > max_bytes or item.file_size / max(1, item.compress_size) > 2000:
                raise ValueError('Archive decompression limit exceeded')
            if name.suffix == '.csv':
                if name.name in self.tables:
                    raise ValueError('Duplicate CSV table name')
                self.tables[name.name] = item.filename
        self.headers = {}

    def rows(self, table, required=()):
        if table not in self.tables:
            raise ValueError(f'Missing required table {table} in {self.path.name}')
        with self.zip.open(self.tables[table]) as stream:
            reader = csv.DictReader(io.TextIOWrapper(stream, encoding='utf-8-sig', newline=''), strict=True)
            fields = reader.fieldnames or []
            self.headers[table] = fields
            if len(fields) != len(set(fields)) or not set(required).issubset(fields):
                raise ValueError(f'Invalid {table} headers: {fields}')
            for row in reader:
                if None in row or any(value is None for value in row.values()):
                    raise ValueError(f'Malformed row in {table}')
                yield row

    def close(self):
        self.zip.close()


def finite_nonnegative(value):
    if value is None or str(value).strip() == '':
        return None
    result = float(value)
    if not math.isfinite(result) or result < 0:
        raise ValueError('Expected a finite nonnegative number')
    return result


def normalize_unit(unit):
    return {'G': 'g', 'MG': 'mg', 'UG': 'mcg', 'µG': 'mcg', 'MCG': 'mcg', 'KCAL': 'kcal', 'KJ': 'kJ'}.get(unit.upper(), unit)


def convert(value, source, destination):
    if source == destination:
        return value
    if source == 'kJ' and destination == 'kcal':
        return value / 4.184
    factors = {'g': 1.0, 'mg': 0.001, 'mcg': 0.000001}
    if source in factors and destination in factors:
        return value * factors[source] / factors[destination]
    raise ValueError(f'Unsupported unit conversion {source} to {destination}')


def aliases(name):
    result = []
    for pattern, replacement in [(r'\bchickpeas\b', 'chana'), (r'\beggplant\b', 'brinjal')]:
        if re.search(pattern, name, re.I):
            result.append(re.sub(pattern, replacement, name, flags=re.I))
    return result


def nutrient_metadata(archive):
    rows = list(archive.rows('nutrient.csv', ['id', 'name', 'unit_name', 'nutrient_nbr']))
    by_id = {row['id']: row for row in rows}
    by_number = collections.defaultdict(list)
    for row in rows:
        by_number[row['nutrient_nbr']].append(row)
    for identifier, spec in REGISTRY.items():
        row = by_id.get(identifier)
        if not row or row['nutrient_nbr'] != spec['usdaNumber'] or normalize_unit(row['unit_name']) != spec['unit']:
            raise ValueError(f'Nutrient metadata mismatch for USDA {identifier}')
        if identifier != '2000' and row['name'].casefold() != spec['usdaName'].casefold():
            raise ValueError(f'Nutrient identity mismatch for USDA {identifier}')
        if identifier == '2000' and row['name'] not in ('Sugars, Total', 'Total Sugars'):
            raise ValueError('Total sugars metadata mismatch')
    return by_id, by_number


def normalize(path, dataset, metadata):
    archive = Archive(path)
    report = {'archive': pathlib.Path(path).name, 'dataset': dataset, 'rejected': collections.Counter(), 'examples': [], 'missing': {}, 'headers': archive.headers}
    def reject(reason, detail):
        report['rejected'][reason] += 1
        if len(report['examples']) < 100:
            report['examples'].append({'reason': reason, 'detail': detail})
    try:
        by_id, by_number = nutrient_metadata(archive)
        categories = {}
        if dataset == 'fndds':
            for row in archive.rows('wweia_food_category.csv', ['wweia_food_category', 'wweia_food_category_description']):
                categories[row['wweia_food_category']] = row['wweia_food_category_description']
        else:
            for row in archive.rows('food_category.csv', ['id', 'description']):
                categories[row['id']] = row['description']
        measures = {row['id']: row['name'] for row in archive.rows('measure_unit.csv', ['id', 'name'])}
        expected_type = {'foundation': 'foundation_food', 'sr-legacy': 'sr_legacy_food', 'fndds': 'survey_fndds_food'}[dataset]
        foods = {}
        for row in archive.rows('food.csv', ['fdc_id', 'data_type', 'description', 'food_category_id', 'publication_date']):
            if row['data_type'] != expected_type:
                continue
            fid = row['fdc_id']
            if re.search(r'\(\s*0\s*%\s*moisture\s*\)|dry matter basis', row['description'], re.I):
                reject('unsupported-dry-matter-basis', fid); continue
            if not fid.isdigit() or not row['description'].strip():
                reject('invalid-food', fid); continue
            if fid in foods:
                if foods[fid]['name'] != row['description'].strip():
                    raise ValueError(f'Conflicting duplicate food ID {fid}')
                reject('exact-duplicate-food', fid); continue
            if len(foods) >= MAX_RECORDS:
                raise ValueError('Food record limit exceeded')
            foods[fid] = {'id': f'usda:{fid}', 'provider': 'usda', 'sourceId': fid, 'dataset': dataset, 'release': metadata['release'], 'name': row['description'].strip(), 'aliases': aliases(row['description']), 'brand': None, 'category': categories.get(row['food_category_id'], 'Uncategorized'), 'preparation': [term for term in ['raw','cooked','dry','dried','prepared','salted','unsalted','roasted','boiled','fried'] if re.search(r'\b' + term + r'\b', row['description'], re.I)], 'basis': 'per100g', 'nutrients': {key: None for key in REGISTRY}, 'portions': [], 'provenance': {'publisher': metadata['publisher'], 'url': metadata['url'], 'archiveSha256': metadata['sha256'], 'retrievedAt': metadata['retrievedAt'], 'sourceNutrientIds': {}, 'notes': [], 'publicationDate': row['publication_date']}, 'evidence': {'diet': 'unknown', 'allergens': 'unknown'}}
        observations = collections.defaultdict(dict)
        conflicts = set()
        namespace = None
        for row in archive.rows('food_nutrient.csv', ['id', 'fdc_id', 'nutrient_id', 'amount']):
            if row['fdc_id'] not in foods:
                continue
            raw = row['nutrient_id']
            if namespace is None and raw in ('1003', '1004', '1005', '1008', '203', '204', '205', '208'):
                namespace = 'fdc-id' if int(raw) >= 1000 else 'nutrient-number'
            # Select the known dataset adapter, then check each ID against reference metadata.
            active_namespace = 'nutrient-number' if dataset == 'fndds' else 'fdc-id'
            if namespace and namespace != active_namespace:
                raise ValueError('Unexpected nutrient ID namespace; inspect the release before changing its adapter')
            candidates = [by_id[raw]] if active_namespace == 'fdc-id' and raw in by_id else by_number.get(raw, []) if active_namespace == 'nutrient-number' else []
            if len(candidates) != 1:
                reject('unresolved-nutrient-id', raw); continue
            meta = candidates[0]
            canonical = meta['id']
            if canonical not in REGISTRY and canonical not in ENERGY_ORDER:
                continue
            key = (row['fdc_id'], canonical)
            try:
                value = finite_nonnegative(row['amount'])
                if value is None:
                    continue
                destination = REGISTRY.get(canonical, {'unit': 'kcal' if canonical != '1062' else 'kJ'})['unit']
                value = convert(value, normalize_unit(meta['unit_name']), destination)
                limit = REGISTRY.get(canonical, {'max': 4184 if canonical == '1062' else 1000})['max']
                if value > limit:
                    raise ValueError('Nutrient outside per-100g validation bounds')
            except ValueError as error:
                reject('invalid-nutrient', f'{row["fdc_id"]}/{canonical}: {error}')
                conflicts.add(key); continue
            previous = observations[row['fdc_id']].get(canonical)
            if previous and previous[0] != value:
                conflicts.add(key)
                reject('conflicting-nutrient', f'{row["fdc_id"]}/{canonical}')
            else:
                observations[row['fdc_id']][canonical] = (value, raw)
        for fid, food in foods.items():
            values = observations[fid]
            for canonical in REGISTRY:
                if canonical == '1008':
                    continue
                if canonical in values and (fid, canonical) not in conflicts:
                    food['nutrients'][canonical] = values[canonical][0]
                    food['provenance']['sourceNutrientIds'][canonical] = values[canonical][1]
            for energy_id in ENERGY_ORDER:
                if energy_id in values and (fid, energy_id) not in conflicts:
                    food['nutrients']['1008'] = values[energy_id][0] / (4.184 if energy_id == '1062' else 1)
                    food['provenance']['sourceNutrientIds']['1008'] = values[energy_id][1]
                    food['provenance']['notes'].append(f'Energy uses USDA {energy_id}; namespace {namespace or active_namespace}.')
                    break
            if any(key[0] == fid for key in conflicts):
                food['provenance']['notes'].append('Conflicting or rejected nutrient fields remain unavailable; see ETL report.')
        portion_ids = set()
        for row in archive.rows('food_portion.csv', ['id', 'fdc_id', 'gram_weight', 'measure_unit_id', 'portion_description', 'modifier', 'amount']):
            if row['fdc_id'] not in foods:
                continue
            pid = row['id']
            if pid in portion_ids:
                reject('duplicate-portion', pid); continue
            portion_ids.add(pid)
            try:
                grams = finite_nonnegative(row['gram_weight'])
                if grams is None or grams <= 0 or grams > 100_000:
                    raise ValueError('Portion needs a positive gram equivalent')
                label = row['portion_description'].strip()
                if not label:
                    amount = finite_nonnegative(row['amount'])
                    if amount is None or amount <= 0:
                        raise ValueError('Portion amount missing')
                    unit = measures.get(row['measure_unit_id'], '')
                    modifier = row['modifier'].strip()
                    if unit.lower() in ('undetermined', 'unknown', '') or row['measure_unit_id'] == '9999':
                        unit = modifier
                    elif modifier:
                        unit = f'{unit}, {modifier}'
                    if not unit:
                        raise ValueError('Portion label missing')
                    label = f'{amount:g} {unit}'
                foods[row['fdc_id']]['portions'].append({'id': f'usda-portion:{pid}', 'label': label, 'grams': grams, 'source': 'USDA food_portion.csv'})
            except ValueError as error:
                reject('invalid-portion', f'{pid}: {error}')
        result = []
        for food in foods.values():
            if not any(value is not None for value in food['nutrients'].values()):
                reject('food-without-tracked-nutrients', food['id']); continue
            food['portions'].sort(key=lambda item: item['id'])
            result.append(food)
        result.sort(key=lambda food: int(food['sourceId']))
        report['count'] = len(result)
        report['nutrientNamespace'] = namespace
        report['missing'] = {key: sum(food['nutrients'][key] is None for food in result) for key in REGISTRY}
        report['rejected'] = dict(report['rejected'])
        return result, report
    finally:
        archive.close()


def build_pack(pack_id, title, foods, sources, output):
    version = sha256(json_bytes({'schema': 1, 'foods': foods, 'sources': sources}))[:16]
    chunks = []
    for offset in range(0, len(foods), 500):
        part = foods[offset:offset + 500]
        raw = json_bytes(part)
        compressed = gzip.compress(raw, compresslevel=9, mtime=0)
        name = f'{pack_id}-{version}-{offset // 500:03d}.json.gz'
        (output / name).write_bytes(compressed)
        chunks.append({'path': name, 'bytes': len(compressed), 'rawBytes': len(raw), 'sha256': sha256(compressed), 'rawSha256': sha256(raw), 'count': len(part)})
    return {'schemaVersion': 1, 'id': pack_id, 'title': title, 'version': version, 'license': 'CC0-1.0', 'publisher': 'USDA Agricultural Research Service', 'basis': 'per100g', 'count': len(foods), 'compressedBytes': sum(c['bytes'] for c in chunks), 'rawBytes': sum(c['rawBytes'] for c in chunks), 'nutrientSchema': REGISTRY, 'sources': sources, 'chunks': chunks}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', action='append', required=True, help='dataset=local.zip (foundation, sr-legacy, fndds)')
    parser.add_argument('--output', required=True, type=pathlib.Path)
    parser.add_argument('--trusted-index', type=pathlib.Path, help='Explicitly update the application-pinned catalog index')
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    records, sources, reports = {}, {}, []
    for value in args.archive:
        dataset, path = value.split('=', 1)
        if dataset in records or dataset not in ('foundation','sr-legacy','fndds'):
            raise ValueError('Each supported dataset may be supplied only once')
        metadata = json.loads(pathlib.Path(path + '.source.json').read_text())
        source_lock=json.loads((ROOT/'scripts/usda-sources.json').read_text())
        if not any(source['url']==metadata['url'] and source['release']==metadata['release'] and source['expectedSha256']==metadata['sha256'] and pathlib.PurePosixPath(source['url']).name==pathlib.Path(path).name for source in source_lock):
            raise ValueError('Archive provenance differs from the reviewed source lock')
        with pathlib.Path(path).open('rb') as raw_archive:
            actual_hash = hashlib.file_digest(raw_archive, 'sha256').hexdigest()
        if actual_hash != metadata['sha256']:
            raise ValueError('Input archive checksum mismatch')
        food, report = normalize(path, dataset, metadata)
        records[dataset] = food
        sources[dataset] = metadata
        reports.append(report)
        print(f'{dataset}: {len(food)} accepted foods; rejected/omitted {report["rejected"]}', flush=True)
    starter = records.get('foundation', []) + records.get('sr-legacy', [])
    if not starter:
        raise ValueError('Starter needs at least one primary dataset')
    ids = [food['id'] for food in starter]
    if len(ids) != len(set(ids)):
        raise ValueError('Conflicting cross-pack provider IDs')
    packs = [build_pack('usda-starter', 'USDA everyday foods', starter, [sources[k] for k in ['foundation', 'sr-legacy'] if k in sources], args.output)]
    if records.get('fndds'):
        packs.append(build_pack('usda-fndds', 'USDA prepared foods · FNDDS', records['fndds'], [sources['fndds']], args.output))
    for pack in packs:
        (args.output / f'{pack["id"]}.manifest.json').write_bytes(json_bytes(pack) + b'\n')
    index = {'schemaVersion': 1, 'packs': [{'id': pack['id'], 'path': f'{pack["id"]}.manifest.json', 'sha256': sha256(json_bytes(pack) + b'\n'), 'title': pack['title'], 'count': pack['count'], 'compressedBytes': pack['compressedBytes']} for pack in packs]}
    (args.output / 'index.json').write_bytes(json_bytes(index) + b'\n')
    if args.trusted_index:
        args.trusted_index.write_bytes(json_bytes(index) + b'\n')
    (args.output / 'etl-report.json').write_bytes(json_bytes({'schemaVersion': 1, 'reports': reports}) + b'\n')
    referenced={chunk['path'] for pack in packs for chunk in pack['chunks']}
    for previous in args.output.glob('usda-*.json.gz'):
        if previous.name not in referenced and re.fullmatch(r'usda-(starter|fndds)-[a-f0-9]{16}-[0-9]{3}\.json\.gz', previous.name):
            previous.unlink()
    print(json.dumps({'packs': [{key: p[key] for key in ['id', 'version', 'count', 'compressedBytes', 'rawBytes']} for p in packs]}, indent=2))


if __name__ == '__main__':
    main()
