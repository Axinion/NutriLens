import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Locator } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { storedRecords } from './database-helpers';
import type { DiaryEntry } from '../../src/data/diary-models';

async function download(page: Page) {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page
      .getByRole('button', { name: 'Download JSON backup', exact: true })
      .click(),
  ]);
  return readFile((await file.path())!, 'utf8');
}
async function sized(control: Locator) {
  const box = await control.boundingBox();
  expect(box).toBeTruthy();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
}
async function measureSave(page: Page, button: Locator, expected: string) {
  await expect(button).toBeEnabled();
  // The timer starts at the actual UI click and ends at the changed nutrient DOM.
  await page.evaluate((expected) => {
    type TimedWindow = Window & { releaseUpdate?: Promise<number> };
    (window as TimedWindow).releaseUpdate = new Promise((resolve) => {
      document.addEventListener(
        'click',
        () => {
          const start = performance.now();
          const observer = new MutationObserver(() => {
            if (
              document
                .querySelector('[data-testid="daily-protein"]')
                ?.textContent?.includes(expected)
            ) {
              observer.disconnect();
              resolve(performance.now() - start);
            }
          });
          observer.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true,
          });
        },
        { capture: true, once: true },
      );
    });
  }, expected);
  await button.click();
  return page.evaluate(
    () =>
      (window as Window & { releaseUpdate?: Promise<number> }).releaseUpdate!,
  );
}

test('clean local release journey: real USDA diary, Coach, backup restore and update/storage measurements offline', async ({
  page,
  context,
}, testInfo) => {
  const external: string[] = [],
    inference: string[] = [],
    errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/grok/')) inference.push(url.pathname);
    if (url.origin === 'http://localhost:5173') return route.continue();
    external.push(url.origin);
    return route.abort();
  });
  await context.addInitScript(() =>
    Object.defineProperty(navigator, 'onLine', {
      get: () => false,
      configurable: true,
    }),
  );
  // No seeded preferences, catalog, diary, goals or records; use actual UI writes.
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Welcome',
  );
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByRole('heading', { level: 1 })).not.toContainText(
    'Welcome',
  );
  const emptyStorage = await page.evaluate(() => navigator.storage.estimate());
  await page.goto('/search');
  await page
    .getByRole('button', { name: 'Install pack', exact: true })
    .first()
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: '8,227 foods found' }),
  ).toBeVisible({ timeout: 20000 });
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Install pack', exact: true }).click();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Catalog installed on this device' }),
  ).toBeVisible({ timeout: 20000 });
  const catalogStorage = await page.evaluate(() =>
    navigator.storage.estimate(),
  );
  await page
    .getByRole('checkbox', { name: /Save my own daily targets/ })
    .check();
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Your preferences are saved' }),
  ).toBeVisible();
  await page
    .getByLabel('Targets effective from', { exact: true })
    .fill('2026-03-01');
  await page
    .getByLabel('Nutrient target', { exact: true })
    .selectOption('1003');
  await page.getByLabel('Target lower or aim', { exact: true }).fill('70');
  await page
    .getByRole('button', { name: 'Set target in preview', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Save target profile', exact: true })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Target profile saved' }),
  ).toBeVisible();
  await page.goto('/diary');
  await page.getByLabel('Choose diary date').fill('2026-03-08');
  const add = page.getByRole('button', {
    name: 'Add food to breakfast',
    exact: true,
  });
  await sized(add);
  // Exercise the editor using keyboard activation; labels are the screen reader contract.
  await add.focus();
  await page.keyboard.press('Enter');
  let dialog = page.getByRole('dialog');
  await dialog
    .getByRole('searchbox', { name: 'Find food to log' })
    .fill('Bananas, raw');
  await dialog
    .getByRole('list', { name: 'Foods to log' })
    .getByRole('button')
    .filter({ hasText: 'Bananas, raw' })
    .first()
    .click();
  await dialog.getByLabel('Diary weight (g)', { exact: true }).fill('100');
  const confirm = dialog.getByRole('button', {
    name: 'Confirm add to diary',
    exact: true,
  });
  await sized(confirm);
  const addMs = await measureSave(page, confirm, '1.09');
  await expect(dialog).toBeHidden();
  const updates: { grams: number; clickToNutrientDomMs: number }[] = [];
  for (const [grams, expected] of [
    [125, '1.36'],
    [150, '1.64'],
    [175, '1.91'],
    [200, '2.18'],
    [100, '1.09'],
  ] as const) {
    await page
      .getByRole('region', { name: 'Breakfast', exact: true })
      .getByRole('button', { name: 'Edit entry', exact: true })
      .click();
    dialog = page.getByRole('dialog');
    await dialog
      .getByLabel('Diary weight (g)', { exact: true })
      .fill(String(grams));
    const elapsed = await measureSave(
      page,
      dialog.getByRole('button', { name: 'Save entry changes', exact: true }),
      expected,
    );
    await expect(dialog).toBeHidden();
    const entry = (await storedRecords<DiaryEntry>(page, 'diaryEntries'))[0]!;
    expect(entry.grams).toBe(grams);
    expect(entry.nutrientSnapshot['1003']).toBe((1.09 * grams) / 100);
    updates.push({ grams, clickToNutrientDomMs: elapsed });
  }
  await page
    .getByRole('button', { name: 'Mark day complete', exact: true })
    .click();
  await expect(page.getByText('Complete day', { exact: true })).toBeVisible();
  await page.goto('/coach');
  await expect(page.getByRole('article').first()).toBeVisible();
  await expect(page.getByRole('article').first()).toContainText('USDA');
  expect(await storedRecords(page, 'diaryEntries')).toHaveLength(1);
  await page.goto('/recovery');
  const text = await download(page),
    backup = JSON.parse(text);
  expect(backup.appVersion).toBe('0.9.0');
  expect(backup.records.diaryEntries[0].foodId).toBe('usda:173944');
  expect(backup.catalogReferences).toHaveLength(2);
  await page.getByLabel('JSON backup file').setInputFiles({
    name: 'private-release-test.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });
  await page.getByLabel('Restore method').selectOption('replace');
  await page
    .getByRole('button', { name: 'Preview import', exact: true })
    .click();
  dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('table')).toBeVisible();
  await dialog
    .getByLabel('I reviewed these changes and saved any backup I need.')
    .check();
  await dialog.getByLabel('Type REPLACE MY DATA').fill('REPLACE MY DATA');
  await dialog
    .getByRole('button', { name: 'Confirm import', exact: true })
    .click();
  await page.getByRole('button', { name: 'Reload current data' }).click();
  const restored = JSON.parse(await download(page));
  expect(restored.records).toEqual(backup.records);
  await page.goto('/diary');
  // Recovery intentionally resets transient selection along with open drafts.
  await page.getByLabel('Choose diary date').fill('2026-03-08');
  await expect(page.getByTestId('daily-protein')).toContainText('1.09');
  await expect(page.getByText('Complete day', { exact: true })).toBeVisible();
  const finalStorage = await page.evaluate(() => navigator.storage.estimate());
  const report = {
    measuredAt: new Date().toISOString(),
    browserVersion: context.browser()!.version(),
    viewport: page.viewportSize(),
    catalogCount: 13658,
    storage: {
      empty: emptyStorage,
      fullCatalog: catalogStorage,
      afterDiaryAndRecovery: finalStorage,
      note: 'Browser origin estimates, not exact physical file sizes; quota varies by context/machine. Separate disposable profile at each viewport.',
    },
    addClickToNutrientDomMs: addMs,
    updates,
    maxUpdateMs: Math.max(...updates.map((s) => s.clickToNutrientDomMs)),
    note: 'Actual UI click to updated nutrient DOM, including repository transaction and live-query render. Five warm edits, not a p95 claim; concurrent browser load. No production instrumentation or personal records.',
    externalRequests: external.length,
    adapterRequests: inference.length,
    backupRoundtrip: true,
  };
  await writeFile(
    `docs/local-release-${testInfo.project.name}-phase9.json`,
    JSON.stringify(report, null, 2) + '\n',
  );
  await testInfo.attach('release-measurements', {
    body: JSON.stringify(report, null, 2),
    contentType: 'application/json',
  });
  expect(external).toEqual([]);
  expect(inference).toEqual([]);
  expect(errors).toEqual([]);
});

test('release diary labels, keyboard editor, contrast and touch targets in both themes', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await page.goto('/search');
  await page
    .getByRole('button', { name: 'Install pack', exact: true })
    .first()
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: '8,227 foods found' }),
  ).toBeVisible({ timeout: 20000 });
  await page.goto('/diary');
  await page.getByLabel('Choose diary date').fill('2026-03-08');
  await page
    .getByRole('button', { name: 'Add food to breakfast', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('searchbox', { name: 'Find food to log' })
    .fill('Bananas, raw');
  await dialog
    .getByRole('list', { name: 'Foods to log' })
    .getByRole('button')
    .filter({ hasText: 'Bananas, raw' })
    .first()
    .click();
  await dialog.getByLabel('Diary weight (g)', { exact: true }).fill('100');
  await dialog
    .getByRole('button', { name: 'Confirm add to diary', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Dismiss diary notice' }).click();
  await expect(page.getByTestId('daily-protein')).toContainText('1.09');
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: `docs/screenshots/release-${theme}-${testInfo.project.name}.png`,
      animations: 'disabled',
    });
  }

  const edit = page
    .getByRole('region', { name: 'Breakfast', exact: true })
    .getByRole('button', { name: 'Edit entry', exact: true });
  await sized(edit);
  await edit.focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByLabel('Diary weight (g)', { exact: true }),
  ).toHaveValue('100');
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(edit).toBeFocused();
});
