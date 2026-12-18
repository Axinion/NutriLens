import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { recoveryFixture } from '../../fixtures/recovery';
import { databaseCounts, storedRecords } from './database-helpers';
async function seed(page: Page) {
  await page.goto('/recovery');
  await expect(
    page.getByRole('heading', { name: 'Backup & recovery', exact: true }),
  ).toBeVisible();
  const records = recoveryFixture();
  await page.evaluate(
    (records) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('nutrilens-local');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(
            Object.keys(records).map((n) =>
              n === 'customFoods' ? 'foods' : n,
            ),
            'readwrite',
          );
          for (const [name, rows] of Object.entries(records))
            for (const row of rows)
              tx.objectStore(name === 'customFoods' ? 'foods' : name).put(row);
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
    records,
  );
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Backup & recovery', exact: true }),
  ).toBeVisible();
  return records;
}
async function download(page: Page, name: string) {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name, exact: true }).click(),
  ]);
  const path = await file.path();
  expect(path).toBeTruthy();
  return readFile(path!, 'utf8');
}
async function preview(page: Page, text: string, method = 'replace') {
  await page.getByLabel('JSON backup file').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });
  await page.getByLabel('Restore method').selectOption(method);
  await page
    .getByRole('button', { name: 'Preview import', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  return page.getByRole('dialog');
}
async function confirm(page: Page, phrase: string, action = 'Confirm import') {
  const dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('I reviewed these changes and saved any backup I need.')
    .check();
  await dialog.getByLabel(`Type ${phrase}`).fill(phrase);
  await dialog.getByRole('button', { name: action, exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Local data updated', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Reload current data' }).click();
  await expect(
    page.getByRole('heading', { name: 'Backup & recovery', exact: true }),
  ).toBeVisible();
}

test('JSON roundtrip, read-only preview, cancel, duplicate merge and exact replacement', async ({
  page,
}) => {
  const original = await seed(page),
    before = await databaseCounts(page);
  const text = await download(page, 'Download JSON backup');
  expect(JSON.parse(text).records.recipeRevisions).toEqual(
    original.recipeRevisions,
  );
  let dialog = await preview(page, text, 'merge');
  await expect(dialog.getByText(/identical records skipped/)).toContainText(
    '0 conflicting',
  );
  expect(await databaseCounts(page)).toEqual(before);
  await expect(
    dialog.getByRole('button', { name: 'Confirm import' }),
  ).toBeDisabled();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(await databaseCounts(page)).toEqual(before);
  await preview(page, text, 'merge');
  await confirm(page, 'MERGE BACKUP');
  expect(await databaseCounts(page)).toEqual(before);
  dialog = await preview(page, text);
  await expect(dialog.getByRole('table')).toBeVisible();
  await confirm(page, 'REPLACE MY DATA');
  const after = JSON.parse(await download(page, 'Download JSON backup'));
  expect(after.records).toEqual(JSON.parse(text).records);
  expect(await storedRecords(page, 'diaryEntries')).toEqual(
    [...original.diaryEntries].sort((a, b) => a.id.localeCompare(b.id)),
  );
});

test('exports ranged CSV and handles damaged and oversized files without writes', async ({
  page,
}) => {
  await seed(page);
  const before = await databaseCounts(page);
  await page.getByLabel('From date').fill('2026-03-08');
  await page.getByLabel('To date').fill('2026-03-08');
  const csv = await download(page, 'Download diary CSV');
  expect(csv).toContain('Bananas, raw');
  expect(csv).toContain('Banana preparation');
  expect(csv).toContain('1093_mg_complete');
  await page.getByLabel('JSON backup file').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{bad'),
  });
  await page.getByRole('button', { name: 'Preview import' }).click();
  await expect(page.getByRole('alert')).toContainText('valid NutriLens');
  await page.getByLabel('JSON backup file').setInputFiles({
    name: 'large.json',
    mimeType: 'application/json',
    buffer: Buffer.alloc(25 * 1024 * 1024 + 1, 32),
  });
  await page.getByRole('button', { name: 'Preview import' }).click();
  await expect(page.getByRole('alert')).toContainText('25 MiB');
  expect(await databaseCounts(page)).toEqual(before);
});

test('confirmed deletion closes other tabs and restores the complete backup offline', async ({
  page,
  context,
}) => {
  const original = await seed(page),
    text = await download(page, 'Download JSON backup');
  const other = await context.newPage();
  await other.goto('/settings');
  await expect(
    other.getByRole('heading', { name: 'Settings', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Review deletion' }).click();
  await expect(
    page.getByRole('dialog').getByRole('button', { name: 'Confirm deletion' }),
  ).toBeDisabled();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();
  expect(await storedRecords(page, 'diaryEntries')).toHaveLength(2);
  await page.getByRole('button', { name: 'Review deletion' }).click();
  await confirm(page, 'DELETE MY DATA', 'Confirm deletion');
  await expect(
    other.getByRole('heading', { name: 'Local data updated', exact: true }),
  ).toBeVisible();
  expect(await storedRecords(page, 'diaryEntries')).toHaveLength(0);
  const requests: string[] = [];
  await context.route('**/*', (route) => {
    if (new URL(route.request().url()).hostname !== 'localhost') {
      requests.push(route.request().url());
      return route.abort();
    }
    return route.continue();
  });
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      get: () => false,
    });
    window.dispatchEvent(new Event('offline'));
  });
  await preview(page, text);
  await confirm(page, 'REPLACE MY DATA');
  expect(await storedRecords(page, 'diaryEntries')).toEqual(
    [...original.diaryEntries].sort((a, b) => a.id.localeCompare(b.id)),
  );
  expect(requests).toEqual([]);
  await other.close();
});

test('accessible light/dark recovery and preview fit the viewport', async ({
  page,
}, info) => {
  await seed(page);
  await expect(
    page.getByRole('heading', { name: 'Backup & recovery', exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: `docs/screenshots/recovery-${info.project.name}.png`,
    fullPage: true,
    animations: 'disabled',
  });
  const text = await download(page, 'Download JSON backup');
  await preview(page, text);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: `docs/screenshots/recovery-preview-${info.project.name}.png`,
    fullPage: true,
    animations: 'disabled',
  });
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Preview import', exact: true }),
  ).toBeFocused();
  await page
    .getByRole('button', { name: 'Review deletion', exact: true })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Review deletion', exact: true }),
  ).toBeFocused();
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
    document.documentElement.style.colorScheme = 'dark';
  });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: `docs/screenshots/recovery-dark-${info.project.name}.png`,
    fullPage: true,
    animations: 'disabled',
  });
});

test('quota failure rolls back replacement and supports a fresh confirmed retry', async ({
  page,
}) => {
  await seed(page);
  const text = await download(page, 'Download JSON backup');
  const before = await databaseCounts(page);
  await preview(page, text);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'diaryEntries') {
        IDBObjectStore.prototype.put = original;
        throw new DOMException('Recovery test quota', 'QuotaExceededError');
      }
      return original.apply(this, args);
    };
  });
  const dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('I reviewed these changes and saved any backup I need.')
    .check();
  await dialog.getByLabel('Type REPLACE MY DATA').fill('REPLACE MY DATA');
  await dialog.getByRole('button', { name: 'Confirm import' }).click();
  await expect(dialog.getByRole('alert')).toContainText('quota');
  expect(await databaseCounts(page)).toEqual(before);
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await preview(page, text);
  await confirm(page, 'REPLACE MY DATA');
  expect(await databaseCounts(page)).toEqual(before);
});

test('emergency copy preserves corrupted rows and replacement repairs local records', async ({
  page,
}) => {
  await seed(page);
  const text = await download(page, 'Download JSON backup');
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('nutrilens-local');
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('goalProfiles', 'readwrite');
          tx.objectStore('goalProfiles').put({
            id: crypto.randomUUID(),
            sequence: 2,
            unsupported: 'preserve me',
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        open.onerror = () => reject(open.error);
      }),
  );
  await page.getByRole('button', { name: 'Download JSON backup' }).click();
  await expect(page.getByRole('alert')).toContainText('schema');
  const emergency = JSON.parse(await download(page, 'Download emergency copy'));
  expect(emergency.format).toBe('nutrilens-recovery');
  expect(emergency.records.goalProfiles).toHaveLength(2);
  await preview(page, text);
  await confirm(page, 'REPLACE MY DATA');
  expect(await storedRecords(page, 'goalProfiles')).toHaveLength(1);
});

test('committed recovery survives blocked legacy cleanup and retry after reload', async ({
  page,
}) => {
  await seed(page);
  await page.evaluate(() =>
    sessionStorage.setItem('test.block-recovery-cleanup', 'yes'),
  );
  const block = () => {
    const original = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (key: string) {
      if (
        key === 'nutrilens.preferences.v1' &&
        sessionStorage.getItem('test.block-recovery-cleanup') === 'yes'
      )
        throw new DOMException(
          'Cleanup blocked by isolated test',
          'SecurityError',
        );
      return original.call(this, key);
    };
  };
  await page.addInitScript(block);
  await page.evaluate(block);
  await page.getByRole('button', { name: 'Review deletion' }).click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('I reviewed these changes and saved any backup I need.')
    .check();
  await dialog.getByLabel('Type DELETE MY DATA').fill('DELETE MY DATA');
  await dialog.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(
    page.getByRole('heading', { name: 'Local data updated' }),
  ).toBeVisible();
  expect(await storedRecords(page, 'diaryEntries')).toHaveLength(0);
  await page.getByRole('button', { name: 'Reload current data' }).click();
  await expect(
    page.getByText('The delete operation committed.', { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText('Your database has not been reset.', { exact: false }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Retry cleanup' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Retry cleanup' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Cleanup is still blocked',
  );
  await page.evaluate(() =>
    sessionStorage.setItem('test.block-recovery-cleanup', 'no'),
  );
  await page.getByRole('button', { name: 'Retry cleanup' }).click();
  await expect(
    page.getByRole('heading', { name: 'Backup & recovery', exact: true }),
  ).toBeVisible();
  expect(await storedRecords(page, 'diaryEntries')).toHaveLength(0);
});
