"""Rebuild all acquired packs in a temporary directory and compare every byte."""
import json
import pathlib
import subprocess
import sys
import tempfile

root=pathlib.Path(__file__).resolve().parents[1]
archives=[('foundation','FoodData_Central_foundation_food_csv_2026-04-30.zip'),('sr-legacy','FoodData_Central_sr_legacy_food_csv_2018-04.zip'),('fndds','FoodData_Central_survey_food_csv_2024-10-31.zip')]
with tempfile.TemporaryDirectory(prefix='nutrilens-verified-rebuild-') as temporary:
    command=[sys.executable,str(root/'scripts/usda_etl.py')]
    for dataset,name in archives:command+=['--archive',f'{dataset}={root/"data/raw"/name}']
    actual=pathlib.Path(temporary)/'catalog'
    trusted=pathlib.Path(temporary)/'trusted-index.json'
    subprocess.run(command+['--output',str(actual),'--trusted-index',str(trusted)],check=True,cwd=root)
    if json.loads(trusted.read_text()) != json.loads((root/'src/data/catalog-index.json').read_text()):raise SystemExit('Compiled trusted index differs')
    expected=root/'public/catalog'
    if {file.name for file in actual.iterdir()}!={file.name for file in expected.iterdir()}:raise SystemExit('Catalog file set differs')
    for file in actual.iterdir():
        if file.read_bytes()!=(expected/file.name).read_bytes():raise SystemExit(f'Non-deterministic output: {file.name}')
    print(f'{len(list(actual.iterdir()))} generated catalog files are byte-identical to the committed artifacts.')
