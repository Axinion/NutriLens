"""Synthetic archive adversarial tests plus independently extracted real USDA fixtures."""
import csv
import gzip
import io
import json
import pathlib
import sys
import tempfile
import unittest
import zipfile
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from usda_etl import Archive, REGISTRY, build_pack, convert, finite_nonnegative, normalize

META = {'id':'test-only-synthetic','release':'test','url':'https://fdc.nal.usda.gov/test-only.zip','archive':'synthetic.zip','bytes':1,'sha256':'a'*64,'retrievedAt':'2026-12-17T00:00:00Z','publisher':'USDA test metadata, synthetic fixture','license':'CC0-1.0','downloadPage':'https://fdc.nal.usda.gov/download-datasets/'}


def csv_text(fields, rows):
    stream=io.StringIO(newline='')
    writer=csv.DictWriter(stream,fieldnames=fields);writer.writeheader();writer.writerows(rows)
    return stream.getvalue()


def synthetic_tables():
    metadata=[{'id':key,'name':value['usdaName'],'unit_name':{'g':'G','mg':'MG','mcg':'UG','kcal':'KCAL'}[value['unit']],'nutrient_nbr':value['usdaNumber']} for key,value in REGISTRY.items()]
    metadata += [{'id':'1062','name':'Energy','unit_name':'kJ','nutrient_nbr':'268'},{'id':'2048','name':'Energy (Atwater Specific Factors)','unit_name':'KCAL','nutrient_nbr':'958'},{'id':'2047','name':'Energy (Atwater General Factors)','unit_name':'KCAL','nutrient_nbr':'957'}]
    return {
      'nutrient.csv':csv_text(['id','name','unit_name','nutrient_nbr'],metadata),
      'food_category.csv':'id,description\n1,Synthetic test category\n',
      'measure_unit.csv':'id,name\n1000,cup\n',
      'food.csv':'fdc_id,data_type,description,food_category_id,publication_date\n1,sr_legacy_food,SYNTHETIC validation item,1,2026-12-17\n',
      'food_nutrient.csv':'id,fdc_id,nutrient_id,amount\n1,1,1003,20\n2,1,1093,0\n3,1,1062,418.4\n',
      'food_portion.csv':'id,fdc_id,gram_weight,measure_unit_id,portion_description,modifier,amount\n1,1,50,1000,,,0.5\n'
    }


class ETLTests(unittest.TestCase):
    def archive(self,tables):
        directory=tempfile.TemporaryDirectory();self.addCleanup(directory.cleanup)
        path=pathlib.Path(directory.name)/'synthetic.zip'
        with zipfile.ZipFile(path,'w',compression=zipfile.ZIP_DEFLATED) as archive:
            for name,content in tables.items():archive.writestr(name,content)
        return path

    def test_scaling_source_zero_and_unknown(self):
        foods,_=normalize(self.archive(synthetic_tables()),'sr-legacy',META)
        self.assertEqual(foods[0]['nutrients']['1003'],20)
        self.assertEqual(foods[0]['nutrients']['1093'],0)
        self.assertIsNone(foods[0]['nutrients']['1079'])
        self.assertAlmostEqual(foods[0]['nutrients']['1008'],100)
        self.assertEqual(foods[0]['portions'][0]['grams'],50)
        self.assertEqual(foods[0]['portions'][0]['label'],'0.5 cup')

    def test_published_energy_precedes_other_energy(self):
        tables=synthetic_tables();tables['food_nutrient.csv']+='4,1,1008,99\n5,1,2048,98\n'
        foods,_=normalize(self.archive(tables),'sr-legacy',META)
        self.assertEqual(foods[0]['nutrients']['1008'],99)

    def test_conflict_is_quarantined_not_overwritten(self):
        tables=synthetic_tables();tables['food_nutrient.csv']+='4,1,1003,22\n'
        foods,report=normalize(self.archive(tables),'sr-legacy',META)
        self.assertIsNone(foods[0]['nutrients']['1003'])
        self.assertEqual(report['rejected']['conflicting-nutrient'],1)

    def test_invalid_values_quarantined(self):
        for value in ['NaN','inf','-1','101']:
            tables=synthetic_tables();tables['food_nutrient.csv']=f'id,fdc_id,nutrient_id,amount\n1,1,1003,{value}\n2,1,1093,0\n'
            foods,report=normalize(self.archive(tables),'sr-legacy',META)
            self.assertIsNone(foods[0]['nutrients']['1003']);self.assertEqual(report['rejected']['invalid-nutrient'],1)

    def test_dry_matter_basis_is_not_advertised_as_edible_weight(self):
        tables=synthetic_tables();tables['food.csv']=tables['food.csv'].replace('SYNTHETIC validation item','Beans Dry (0% moisture)')
        foods,report=normalize(self.archive(tables),'sr-legacy',META)
        self.assertEqual(foods,[]);self.assertEqual(report['rejected']['unsupported-dry-matter-basis'],1)

    def test_malformed_csv_rejected(self):
        tables=synthetic_tables();tables['food.csv']+='2,sr_legacy_food,"unterminated'
        with self.assertRaises(csv.Error):normalize(self.archive(tables),'sr-legacy',META)
        tables=synthetic_tables();tables['food.csv']+='2,sr_legacy_food\n'
        with self.assertRaises(ValueError):normalize(self.archive(tables),'sr-legacy',META)

    def test_missing_tables_rejected(self):
        tables=synthetic_tables();del tables['food.csv']
        with self.assertRaisesRegex(ValueError,'Missing required'):normalize(self.archive(tables),'sr-legacy',META)

    def test_metadata_unit_mismatch_rejected(self):
        tables=synthetic_tables();tables['nutrient.csv']=tables['nutrient.csv'].replace('1008,Energy,KCAL','1008,Energy,kJ')
        with self.assertRaisesRegex(ValueError,'metadata mismatch'):normalize(self.archive(tables),'sr-legacy',META)

    def test_no_unknown_volume_to_mass_conversion(self):
        tables=synthetic_tables();tables['food_portion.csv']='id,fdc_id,gram_weight,measure_unit_id,portion_description,modifier,amount\n1,1,,1000,1 cup,,1\n'
        foods,report=normalize(self.archive(tables),'sr-legacy',META)
        self.assertEqual(foods[0]['portions'],[]);self.assertEqual(report['rejected']['invalid-portion'],1)

    def test_duplicate_foods_exact_only(self):
        tables=synthetic_tables();tables['food.csv']+='1,sr_legacy_food,SYNTHETIC validation item,1,2026-12-17\n'
        foods,report=normalize(self.archive(tables),'sr-legacy',META)
        self.assertEqual(len(foods),1);self.assertEqual(report['rejected']['exact-duplicate-food'],1)
        tables['food.csv']+='1,sr_legacy_food,Conflicting name,1,2026-12-17\n'
        with self.assertRaisesRegex(ValueError,'Conflicting duplicate'):normalize(self.archive(tables),'sr-legacy',META)

    def test_traversal_symlinks_and_expansion_limits(self):
        for name in ['../escape.csv','/absolute.csv','dir\\escape.csv']:
            with self.assertRaises(ValueError):Archive(self.archive({name:'test'}))
        path=self.archive({'large.csv':'x'*1000})
        with self.assertRaises(ValueError):Archive(path,max_bytes=100)
        path=self.archive({})
        with zipfile.ZipFile(path,'a') as archive:
            entry=zipfile.ZipInfo('link.csv');entry.create_system=3;entry.external_attr=0o120777<<16;archive.writestr(entry,'target')
        with self.assertRaisesRegex(ValueError,'symlink'):Archive(path)

    def test_deterministic_rerun(self):
        foods,_=normalize(self.archive(synthetic_tables()),'sr-legacy',META)
        with tempfile.TemporaryDirectory() as first,tempfile.TemporaryDirectory() as second:
            a=build_pack('usda-starter','Synthetic test only',foods,[META],pathlib.Path(first));b=build_pack('usda-starter','Synthetic test only',foods,[META],pathlib.Path(second))
            self.assertEqual(a,b)
            self.assertEqual((pathlib.Path(first)/a['chunks'][0]['path']).read_bytes(),(pathlib.Path(second)/b['chunks'][0]['path']).read_bytes())

    def test_nutrient_units_no_iu_guess(self):
        self.assertAlmostEqual(convert(418.4,'kJ','kcal'),100)
        self.assertEqual(convert(1000,'mg','g'),1)
        with self.assertRaises(ValueError):convert(1,'IU','mcg')
        self.assertIsNone(finite_nonnegative(''))
        self.assertEqual(finite_nonnegative('0'),0)

    def test_real_source_record_cross_checks(self):
        fixtures=pathlib.Path(__file__).resolve().parents[2]/'fixtures/usda'
        foods={f['sourceId']:f for f in json.loads((fixtures/'foods.json').read_text())}
        sources=json.loads((fixtures/'source-records.json').read_text())
        registry={**{k:k for k in REGISTRY},**{v['usdaNumber']:k for k,v in REGISTRY.items()}}
        for record in sources:
            food=foods[record['food']['fdc_id']]
            self.assertEqual(food['name'],record['food']['description'])
            for row in record['rawNutrients']:
                self.assertEqual(food['nutrients'][registry[row['nutrient_id']]],float(row['amount']))
        banana=foods['173944'];self.assertEqual(banana['nutrients']['1008'],89);self.assertEqual(banana['nutrients']['1003'],1.09)


if __name__ == '__main__':unittest.main()
