// Separate, disposable Chrome profile. Never opens the user's browser profile.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const origin = 'http://localhost:5173';
const temporary = await mkdtemp(join(tmpdir(), 'nutrilens-restart-'));
let server, context;
async function startServer() {
  try {
    await fetch(origin);
    throw new Error(
      'Port 5173 is already serving. Stop dev/preview before the restart test.',
    );
  } catch (error) {
    if (!String(error).includes('fetch failed')) throw error;
  }
  server = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', 'preview'],
    { stdio: 'pipe' },
  );
  let output = '';
  server.stdout.on('data', (chunk) => (output += chunk));
  server.stderr.on('data', (chunk) => (output += chunk));
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`Preview failed: ${output}`);
    try {
      if ((await fetch(origin)).ok) return;
    } catch {
      /* Wait for strict loopback listener. */
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Preview did not become ready: ${output}`);
}
async function stopServer() {
  if (server && server.exitCode === null) {
    const exited = once(server, 'exit');
    server.kill('SIGTERM');
    await exited;
  }
  server = undefined;
}
async function openBrowser() {
  context = await chromium.launchPersistentContext(join(temporary, 'profile'), {
    channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome',
    headless: true,
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  await context.route('**/*', (route) =>
    new URL(route.request().url()).hostname === 'localhost'
      ? route.continue()
      : route.abort(),
  );
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'onLine', {
      get: () => false,
      configurable: true,
    });
  });
  const page = await context.newPage();
  await page.goto(`${origin}/recovery`);
  await page
    .getByRole('heading', { name: 'Backup & recovery', exact: true })
    .waitFor();
  return page;
}
async function backup(page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page
      .getByRole('button', { name: 'Download JSON backup', exact: true })
      .click(),
  ]);
  return JSON.parse(await readFile(await download.path(), 'utf8'));
}
try {
  await startServer();
  let page = await openBrowser();
  const foods = JSON.parse(await readFile('fixtures/usda/foods.json', 'utf8'));
  const food = foods.find((f) => f.id === 'usda:173944');
  const now = new Date().toISOString();
  const entry = {
    id: crypto.randomUUID(),
    revision: crypto.randomUUID(),
    schemaVersion: 1,
    localDate: '2026-03-08',
    meal: 'breakfast',
    originalTimezone: 'America/Chicago',
    foodId: food.id,
    displayNameSnapshot: food.name,
    foodSnapshot: food,
    grams: 125,
    portionSnapshot: null,
    nutrientSnapshot: Object.fromEntries(
      Object.entries(food.nutrients).map(([id, value]) => [
        id,
        value === null ? null : value * 1.25,
      ]),
    ),
    sourceVersion: food.release,
    createdAt: now,
    updatedAt: now,
  };
  const goal = {
    id: crypto.randomUUID(),
    sequence: 1,
    effectiveFrom: '2026-03-01',
    createdAt: now,
    referenceContext: null,
    goals: {
      1003: {
        kind: 'minimum',
        min: 70,
        max: null,
        upperLimit: null,
        source: 'manual',
        referenceVersion: null,
        referenceUrl: null,
      },
    },
  };
  await page.evaluate(
    ({ entry, goal, now }) =>
      new Promise((resolve, reject) => {
        const request = globalThis.indexedDB.open('nutrilens-local');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction(
            ['diaryEntries', 'dayStatuses', 'goalProfiles', 'mealTemplates'],
            'readwrite',
          );
          tx.objectStore('diaryEntries').put(entry);
          tx.objectStore('goalProfiles').put(goal);
          tx.objectStore('dayStatuses').put({
            localDate: entry.localDate,
            status: 'complete',
            updatedAt: now,
          });
          tx.objectStore('mealTemplates').put({
            id: crypto.randomUUID(),
            revision: crypto.randomUUID(),
            name: 'Restart test — USDA banana',
            entries: [entry],
            createdAt: now,
            updatedAt: now,
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            reject(tx.error);
          };
        };
      }),
    { entry, goal, now },
  );
  const before = await backup(page);
  assert.equal(before.records.diaryEntries.length, 1);
  await context.close();
  context = undefined;
  await stopServer();
  await startServer();
  page = await openBrowser();
  const after = await backup(page);
  assert.deepEqual(after.records, before.records);
  assert.equal(
    after.records.diaryEntries[0].nutrientSnapshot['1003'],
    food.nutrients['1003'] * 1.25,
  );
  const report = {
    checkedAt: new Date().toISOString(),
    origin,
    browser: await context.browser()?.version(),
    profile: 'disposable persistent Chrome profile; removed after test',
    serverRestarts: 1,
    browserRestarts: 1,
    externalNetwork: 'blocked both sessions; navigator offline',
    recordsPreserved: true,
    diaryEntries: 1,
    dayStatuses: 1,
    goalProfiles: 1,
    mealTemplates: 1,
    sourceFood: food.id,
    sourceRelease: food.release,
    notes:
      'Actual preview process and persistent browser context closed and restarted at the identical origin. Real USDA source snapshots and full goal/template history compared exactly. Not the user profile.',
  };
  await writeFile(
    'docs/restart-validation-phase8.json',
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(
    'PASS: production server/browser restart preserved exact backup records and verified USDA totals offline.',
  );
} finally {
  if (context) await context.close();
  await stopServer();
  await rm(temporary, { recursive: true, force: true });
}
