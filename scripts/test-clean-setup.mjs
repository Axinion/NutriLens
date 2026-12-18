// Validate the distributable source in isolation, without private files or raw data.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import { arch, cpus, platform, release, tmpdir, totalmem } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
const root = resolve(import.meta.dirname, '..');
const temporary = await mkdtemp(join(tmpdir(), 'nutrilens-setup-'));
const run = (command, args, cwd) => {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.status !== 0)
    throw new Error(
      `${command} ${args.join(' ')} failed:\n${result.stdout}\n${result.stderr}`,
    );
  return result.stdout;
};
try {
  const paths = run(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
    root,
  )
    .split('\0')
    .filter(Boolean);
  // This also verifies a normal source checkout doesn't depend on local secrets/data.
  assert(
    !paths.some(
      (p) =>
        p.startsWith('data/raw/') ||
        p.startsWith('.local/') ||
        (p.startsWith('.env') && p !== '.env.grok.example'),
    ),
  );
  for (const path of paths) {
    assert(!path.startsWith('/') && !path.split('/').includes('..'));
    assert(
      (await lstat(join(root, path))).isFile(),
      `Source must be a regular file: ${path}`,
    );
    await mkdir(dirname(join(temporary, path)), { recursive: true });
    await copyFile(join(root, path), join(temporary, path));
  }
  const started = performance.now();
  const offline = process.argv.includes('--offline');
  const install = run(
    'npm',
    [
      'ci',
      '--no-audit',
      '--cache',
      join(root, '.npm-cache'),
      ...(offline ? ['--offline'] : []),
    ],
    temporary,
  );
  process.stdout.write(install);
  process.stdout.write(run('npm', ['run', 'check'], temporary));
  const bundles = [];
  for (const name of (await readdir(join(temporary, 'dist/assets'))).sort()) {
    const bytes = await readFile(join(temporary, 'dist/assets', name));
    bundles.push({
      file: name,
      bytes: bytes.length,
      gzipBytes: gzipSync(bytes).length,
    });
    if (/\.(js|html)$/.test(name)) {
      const text = bytes.toString('utf8');
      for (const marker of [
        'readFileSync',
        'grok-budget.lock',
        'test-only-key-never-a-real-credential',
      ])
        assert(!text.includes(marker), `Server-only marker in ${name}`);
    }
  }
  assert(
    (await readFile(join(temporary, 'dist/index.html'), 'utf8')).includes(
      '/assets/',
    ),
  );
  assert(
    (await readdir(join(temporary, 'dist/catalog'))).includes('index.json'),
  );
  for (const file of ['THIRD_PARTY_LICENSES.txt', 'THIRD_PARTY_NOTICES.txt'])
    assert((await readFile(join(temporary, 'dist', file))).length > 0);
  const report = {
    appVersion: JSON.parse(
      await readFile(join(temporary, 'package.json'), 'utf8'),
    ).version,
    checkedAt: new Date().toISOString(),
    sourceFiles: paths.length,
    node: process.version,
    npm: run('npm', ['--version'], root).trim(),
    host: {
      platform: platform(),
      release: release(),
      arch: arch(),
      cpu: cpus()[0]?.model,
      logicalCpus: cpus().length,
      memoryBytes: totalmem(),
    },
    dependencyInstall: offline
      ? 'Lockfile install from existing local npm cache, with --offline; not a fresh OS/network-download test.'
      : 'Lockfile install; registry may be reached. Not a fresh OS test.',
    noPrivateConfigOrRawArchives: true,
    checks: [
      'npm ci --no-audit',
      'npm run check',
      'static dist HTML/assets/catalog and license notices present',
      'server-only marker exclusion',
    ],
    elapsedMs: performance.now() - started,
    bundles,
  };
  await writeFile(
    join(root, 'docs/clean-setup-phase9.json'),
    JSON.stringify(report, null, 2) + '\n',
  );
  process.stdout.write(
    'Disposable clean-source setup and all checks passed.\n',
  );
} finally {
  // Only this script's unique disposable source directory is removed.
  await rm(temporary, { recursive: true, force: true });
}
