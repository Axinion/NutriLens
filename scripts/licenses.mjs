import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const entries = Object.entries(lock.packages)
  .filter(([location]) => location)
  .map(([location, record]) => {
    const installed = existsSync(path.join(location, 'package.json'));
    const licenseFiles = installed
      ? readdirSync(location).filter((name) =>
          /^(licen[cs]e|copying|notice)(\.|$)/i.test(name),
        )
      : [];
    return {
      package: location.slice(location.lastIndexOf('node_modules/') + 13),
      version: record.version,
      license: record.license ?? 'UNDECLARED',
      development: record.dev === true,
      optional: record.optional === true,
      installed,
      location,
      licenseFiles: licenseFiles.map((file) => ({
        path: path.join(location, file),
        sha256: createHash('sha256')
          .update(readFileSync(path.join(location, file)))
          .digest('hex'),
      })),
    };
  })
  .sort(
    (a, b) =>
      a.package.localeCompare(b.package) || a.version.localeCompare(b.version),
  );

const unresolved = entries.filter((entry) => entry.license === 'UNDECLARED');
const unexpected = entries.filter(
  (entry) =>
    !(entry.development && entry.license === 'MPL-2.0') &&
    !/^(MIT|ISC|BSD-2-Clause|BSD-3-Clause|Apache-2.0|0BSD|CC0-1.0|CC-BY-4.0|Python-2.0|BlueOak-1.0.0|\(MIT OR CC0-1.0\)|\(MIT OR Apache-2.0\)|\(Apache-2.0 OR MIT\))$/.test(
      entry.license,
    ),
);
writeFileSync(
  'docs/dependency-licenses.json',
  `${JSON.stringify(entries, null, 2)}\n`,
);
const md = [
  '# Dependency license inventory',
  '',
  'Generated from the exact npm lockfile with `npm run licenses`. Includes optional platform packages; absent platform binaries are marked in the JSON inventory. Installed license files are recorded with SHA-256 hashes. This inventory is not a legal opinion or a security audit.',
  '',
  '| Package | Version | License | Scope |',
  '| --- | --- | --- | --- |',
  ...entries.map(
    (entry) =>
      `| ${entry.package} | ${entry.version} | ${entry.license} | ${entry.development ? 'development' : 'runtime'} |`,
  ),
  '',
  `Undeclared licenses: ${unresolved.length}. Licenses requiring additional review: ${unexpected.length}.`,
  '',
];
writeFileSync('docs/dependency-licenses.md', md.join('\n'));
const runtime = entries.filter(
  (entry) => !entry.development && entry.installed,
);
const missingRuntimeLicenses = runtime.filter(
  // Preserve actual installed license texts for standalone dist distribution.
  (entry) => entry.licenseFiles.length === 0,
);
writeFileSync(
  'public/THIRD_PARTY_NOTICES.txt',
  readFileSync('THIRD_PARTY_NOTICES.md', 'utf8'),
);
writeFileSync(
  'public/THIRD_PARTY_LICENSES.txt',
  [
    'NutriLens runtime dependency license notices (generated with npm run licenses).',
    'shadcn/ui adaptations: MIT, Copyright (c) 2023 shadcn. See THIRD_PARTY_NOTICES.md in the source distribution.',
    ...runtime.map((entry) =>
      [
        `\n=== ${entry.package}@${entry.version} (${entry.license}) ===\n`,
        ...entry.licenseFiles.map((file) =>
          readFileSync(file.path, 'utf8').replace(/\r\n/g, '\n'),
        ),
      ].join('\n'),
    ),
  ].join('\n\n'),
);
console.log(
  `${entries.length} locked packages inventoried; ${unresolved.length} undeclared; ${unexpected.length} require review.`,
);
if (unexpected.length || missingRuntimeLicenses.length) {
  console.error(
    unexpected
      .map(({ package: name, license }) => `${name}: ${license}`)
      .join('\n'),
  );
  process.exitCode = 1;
  if (missingRuntimeLicenses.length)
    console.error(
      'Missing actual runtime license texts:',
      missingRuntimeLicenses.map((entry) => entry.package),
    );
}
