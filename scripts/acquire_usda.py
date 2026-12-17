"""Explicit, bounded USDA setup downloads. Never invoked by npm install/build."""
import argparse
import datetime
import hashlib
import json
import pathlib
import urllib.parse
import urllib.request


def download(source, output, limit=300 * 1024 * 1024):
    url = source['url']
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != 'https' or parsed.hostname != 'fdc.nal.usda.gov':
        raise ValueError('Only the official HTTPS USDA download host is allowed')
    name = pathlib.PurePosixPath(parsed.path).name
    if not name.endswith('.zip'):
        raise ValueError('Expected a ZIP archive')
    target = output / name
    metadata = output / (name + '.source.json')
    if target.exists() and metadata.exists():
        existing = json.loads(metadata.read_text())
        with target.open('rb') as cached:
            actual = hashlib.file_digest(cached, 'sha256').hexdigest()
        if source.get('expectedSha256') and actual != source['expectedSha256']:
            raise ValueError('Cached archive differs from the pinned source checksum')
        if actual == existing['sha256']:
            print(f"Verified cached {source['id']}: {target.stat().st_size:,} bytes", flush=True)
            return existing
        raise ValueError(f'Cached archive checksum mismatch: {target}')
    request = urllib.request.Request(url, headers={'User-Agent': 'NutriLens-local-setup/0.2 (explicit USDA CSV download)'})
    temporary = target.with_suffix('.part')
    digest = hashlib.sha256()
    total = 0
    try:
        with urllib.request.urlopen(request, timeout=60) as response, temporary.open('wb') as destination:
            if urllib.parse.urlparse(response.url).hostname != 'fdc.nal.usda.gov':
                raise ValueError('Unexpected download redirect host')
            if int(response.headers.get('Content-Length', 0)) > limit:
                raise ValueError('Archive exceeds configured download limit')
            while chunk := response.read(1024 * 1024):
                total += len(chunk)
                if total > limit:
                    raise ValueError('Archive exceeds configured download limit')
                digest.update(chunk)
                destination.write(chunk)
                if total % (20 * 1024 * 1024) == 0:
                    print(f"{source['id']}: {total // 1024 // 1024} MiB downloaded", flush=True)
        if source.get('expectedSha256') and digest.hexdigest() != source['expectedSha256']:
            raise ValueError('USDA archive changed from the pinned checksum; inspect before updating the source lock')
        temporary.replace(target)
    except BaseException:
        temporary.unlink(missing_ok=True)
        raise
    record = {**{key: source[key] for key in ['id','release','url']}, 'archive': name, 'bytes': total, 'sha256': digest.hexdigest(), 'retrievedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'publisher': 'USDA Agricultural Research Service', 'license': 'CC0-1.0', 'downloadPage': 'https://fdc.nal.usda.gov/download-datasets/'}
    metadata.write_text(json.dumps(record, indent=2) + '\n')
    print(f"Downloaded {source['id']}: {total:,} bytes; sha256 {record['sha256']}", flush=True)
    return record


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sources', type=pathlib.Path, default=pathlib.Path('scripts/usda-sources.json'))
    parser.add_argument('--output', type=pathlib.Path, required=True)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    sources = json.loads(args.sources.read_text())
    for source in sources:
        download(source, args.output)


if __name__ == '__main__':
    main()
