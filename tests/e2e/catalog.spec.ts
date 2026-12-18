import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { defaultPreferences, PREFERENCES_KEY } from '../../src/lib/preferences';
import { databaseCounts, storedPreferences } from './database-helpers';
import index from '../../public/catalog/index.json' with { type: 'json' };
import starterManifest from '../../public/catalog/usda-starter.manifest.json' with { type: 'json' };

async function openSearch(page: Page) {
  await page.addInitScript(
    ({ key, value }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(value));
    },
    { key: PREFERENCES_KEY, value: { ...defaultPreferences, onboarded: true } },
  );
  await page.goto('/search');
  await expect(
    page.getByRole('searchbox', { name: 'Search local foods' }),
  ).toBeVisible();
}
async function installStarter(page: Page) {
  const packs = page.getByRole('region', { name: 'Catalog packs' });
  await packs
    .getByRole('button', { name: 'Install pack', exact: true })
    .first()
    .click();
  await expect(
    page.getByRole('status').filter({
      hasText: `${starterManifest.count.toLocaleString()} foods found`,
    }),
  ).toBeVisible({ timeout: 20000 });
}
async function query(page: Page, value: string) {
  await page.getByRole('searchbox', { name: 'Search local foods' }).fill(value);
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Searching your local catalog' }),
  ).toHaveCount(0);
}
async function openBanana(page: Page) {
  await query(page, 'Bananas, raw');
  await page
    .getByRole('button')
    .filter({ hasText: 'Bananas, raw' })
    .first()
    .click();
  await expect(
    page
      .getByRole('dialog')
      .getByRole('heading', { name: 'Bananas, raw', exact: true }),
  ).toBeVisible();
}

test('installs a verified pack, searches offline, scales real records, and keeps provenance', async ({
  page,
}, testInfo) => {
  const external: string[] = [];
  await page.route('**/*', async (route) => {
    if (new URL(route.request().url()).hostname === 'localhost')
      await route.continue();
    else {
      external.push(route.request().url());
      await route.abort();
    }
  });
  await openSearch(page);
  await installStarter(page);
  await page.reload();
  await expect(
    page.getByRole('status').filter({
      hasText: `${starterManifest.count.toLocaleString()} foods found`,
    }),
  ).toBeVisible();
  await openBanana(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Weight (g)').fill('50');
  expect(
    await dialog
      .locator('.nutrient-table-wrap')
      .evaluate((element) => element.getBoundingClientRect().height),
  ).toBeGreaterThan(200);
  const protein = dialog.getByRole('row').filter({
    has: page.getByRole('rowheader', { name: 'Protein', exact: true }),
  });
  await expect(protein.getByRole('cell').nth(0)).toHaveText('1.09 g');
  await expect(protein.getByRole('cell').nth(1)).toHaveText('0.55 g');
  await dialog.getByLabel('Weight (g)').fill('150');
  await expect(protein.getByRole('cell').nth(1)).toHaveText('1.64 g');
  await dialog.getByLabel('Weight (g)').fill('0');
  await expect(
    dialog.getByText(/Enter a positive, finite quantity/),
  ).toBeVisible();
  await dialog.getByLabel('Weight (g)').fill('100');
  await dialog.getByLabel('Portion unit').selectOption({ index: 1 });
  await expect(dialog.getByLabel('Number of portions')).toHaveValue('1');
  await dialog
    .locator('summary')
    .filter({ hasText: 'Source, basis & provenance' })
    .click();
  await expect(dialog.getByText('usda:173944', { exact: true })).toBeVisible();
  await expect(
    dialog.locator('dd').filter({ hasText: /^2018-04$/ }),
  ).toBeVisible();
  await dialog
    .getByRole('button', { name: 'Favorite food', exact: true })
    .click();
  await expect(
    dialog.getByRole('button', { name: 'Favorited', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  const accessibility = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(accessibility.violations).toEqual([]);
  await page.screenshot({
    path: `docs/screenshots/food-detail-${testInfo.project.name}.png`,
    fullPage: false,
    animations: 'disabled',
  });
  await page.keyboard.press('Escape');
  await page.getByRole('checkbox', { name: 'Favorites only' }).check();
  await expect(
    page.getByRole('status').filter({ hasText: '1 foods found' }),
  ).toBeVisible();
  expect(external).toEqual([]);
  expect((await databaseCounts(page)).entrySnapshots).toBe(0);
});

test('searches aliases, raw/cooked variants, prefixes, fuzzy terms and filters', async ({
  page,
}) => {
  await openSearch(page);
  await installStarter(page);
  await query(page, 'chana cooked');
  const results = page.getByRole('list', { name: 'Food search results' });
  await expect(results).toContainText('Chickpeas');
  await expect(results).toContainText('cooked');
  await query(page, 'chana raw');
  await expect(results).toContainText('raw');
  await query(page, 'brinjal');
  await expect(results).toContainText('Eggplant');
  await query(page, 'bananna');
  await expect(results).toContainText('Bananas');
  await query(page, 'bana');
  await expect(results).toContainText('Bananas');
  await page.getByLabel('Source', { exact: true }).selectOption('foundation');
  await expect(results).not.toContainText('USDA sr-legacy');
  await page
    .getByRole('button', { name: 'Clear food filters', exact: true })
    .click();
  await page
    .getByLabel('Category', { exact: true })
    .selectOption('Fruits and Fruit Juices');
  await expect(results).toContainText('Fruits and Fruit Juices');
  await page.getByLabel('Brand', { exact: true }).fill('brand absent here');
  await expect(
    page.getByRole('heading', { name: 'No matching foods here yet.' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Reset search', exact: true }).click();
  await expect(
    page.getByText(`Page 1 of ${Math.ceil(starterManifest.count / 20)}`, {
      exact: true,
    }),
  ).toBeVisible();
  const first = await results.getByRole('button').first().textContent();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(
    page.getByText(`Page 2 of ${Math.ceil(starterManifest.count / 20)}`, {
      exact: true,
    }),
  ).toBeVisible();
  await expect(results.getByRole('button').first()).not.toHaveText(first ?? '');
});

test('custom labels save, edit, reload and delete without diary writes', async ({
  page,
}) => {
  await openSearch(page);
  await page
    .getByRole('button', { name: 'Create custom food', exact: true })
    .click();
  const editor = page.getByRole('dialog');
  await editor
    .getByLabel('Food name', { exact: true })
    .fill('My measured label');
  await editor
    .getByLabel('Brand (optional)', { exact: true })
    .fill('Local label brand');
  await editor
    .getByLabel('Nutrition label basis', { exact: true })
    .selectOption('perServing');
  await editor
    .getByLabel('Weight of one label serving (g)', { exact: true })
    .fill('50');
  await editor.getByLabel('Protein', { exact: true }).fill('10');
  await editor.getByLabel('Sodium', { exact: true }).fill('0');
  await editor
    .getByRole('button', { name: 'Save custom food', exact: true })
    .click();
  const detail = page.getByRole('dialog');
  await expect(
    detail.getByRole('heading', { name: 'My measured label', exact: true }),
  ).toBeVisible();
  await expect(
    detail.getByRole('row').filter({
      has: page.getByRole('rowheader', { name: 'Protein', exact: true }),
    }),
  ).toContainText('20 g');
  await expect(
    detail.getByRole('row').filter({
      has: page.getByRole('rowheader', { name: 'Sodium', exact: true }),
    }),
  ).toContainText('0 mg');
  await expect(
    detail.getByRole('row').filter({
      has: page.getByRole('rowheader', { name: 'Fiber', exact: true }),
    }),
  ).toContainText('Unavailable');
  await detail
    .getByRole('button', { name: 'Edit custom food', exact: true })
    .click();
  const edit = page.getByRole('dialog').filter({
    has: page.getByRole('heading', {
      name: 'Edit your custom food',
      exact: true,
    }),
  });
  await edit.getByLabel('Protein', { exact: true }).fill('15');
  await edit
    .getByRole('button', { name: 'Save food changes', exact: true })
    .click();
  await expect(
    page
      .getByRole('dialog')
      .getByRole('row')
      .filter({
        has: page.getByRole('rowheader', { name: 'Protein', exact: true }),
      }),
  ).toContainText('30 g');
  await page.keyboard.press('Escape');
  await page.reload();
  await page.getByLabel('Source', { exact: true }).selectOption('custom');
  await expect(
    page.getByRole('list', { name: 'Food search results' }),
  ).toContainText('My measured label');
  await page
    .getByRole('button')
    .filter({ hasText: 'My measured label' })
    .click();
  await page
    .getByRole('button', { name: 'Delete custom food', exact: true })
    .click();
  await page.getByRole('button', { name: 'Keep food', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'My measured label', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Delete custom food', exact: true })
    .click();
  await page.getByRole('button', { name: 'Delete food', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Custom food deleted.' }),
  ).toBeVisible();
  expect((await databaseCounts(page)).foods).toBe(0);
  expect((await databaseCounts(page)).entrySnapshots).toBe(0);
});

test('invalid or absent label weight and negative nutrients are not saved', async ({
  page,
}) => {
  await openSearch(page);
  await page
    .getByRole('button', { name: 'Create custom food', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Food name', { exact: true }).fill('Validation only');
  await dialog
    .getByLabel('Nutrition label basis', { exact: true })
    .selectOption('per100ml');
  await dialog.getByLabel('Protein', { exact: true }).fill('10');
  await dialog
    .getByRole('button', { name: 'Save custom food', exact: true })
    .click();
  expect(
    await dialog
      .getByLabel('Documented weight of 100 mL (g)', { exact: true })
      .evaluate((field: HTMLInputElement) => field.validity.valid),
  ).toBe(false);
  await dialog
    .getByLabel('Documented weight of 100 mL (g)', { exact: true })
    .fill('100');
  await dialog.getByLabel('Protein', { exact: true }).fill('-1');
  await dialog
    .getByRole('button', { name: 'Save custom food', exact: true })
    .click();
  expect((await databaseCounts(page)).foods).toBe(0);
});

test('corrupted chunks roll back, retry succeeds and optional pack removal preserves custom data', async ({
  page,
}) => {
  await openSearch(page);
  await page.route(`**/catalog/${starterManifest.chunks[0]!.path}`, (route) =>
    route.fulfill({ body: 'not gzip', contentType: 'application/gzip' }),
  );
  await page
    .getByRole('button', { name: 'Install pack', exact: true })
    .first()
    .click();
  await expect(page.getByRole('alert')).toContainText('checksum');
  expect((await databaseCounts(page)).foods).toBe(0);
  await page.unroute(`**/catalog/${starterManifest.chunks[0]!.path}`);
  await installStarter(page);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Install pack', exact: true }).click();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Catalog installed on this device' }),
  ).toBeVisible({ timeout: 20000 });
  expect((await databaseCounts(page)).foods).toBe(
    starterManifest.count + index.packs[1]!.count,
  );
  await page
    .getByRole('button', {
      name: 'Remove USDA prepared foods · FNDDS',
      exact: true,
    })
    .click();
  await page.getByRole('button', { name: 'Keep pack', exact: true }).click();
  expect((await databaseCounts(page)).catalogs).toBe(2);
  await page
    .getByRole('button', {
      name: 'Remove USDA prepared foods · FNDDS',
      exact: true,
    })
    .click();
  await page.getByRole('button', { name: 'Remove pack', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Catalog removed.' }),
  ).toBeVisible();
  expect((await databaseCounts(page)).foods).toBe(starterManifest.count);
});

test('local file import verifies the bundled manifest and chunks', async ({
  page,
}) => {
  await openSearch(page);
  const files = [
    `public/catalog/${index.packs[0]!.path}`,
    ...starterManifest.chunks.map((chunk) => `public/catalog/${chunk.path}`),
  ];
  await page
    .getByLabel('Select local USDA manifest and chunks', { exact: true })
    .setInputFiles(files);
  await expect(
    page.getByRole('status').filter({
      hasText: `${starterManifest.count.toLocaleString()} foods found`,
    }),
  ).toBeVisible({ timeout: 20000 });
  expect((await databaseCounts(page)).foods).toBe(starterManifest.count);
});

test('migration preserves preferences in IndexedDB and remains local across reload', async ({
  page,
}) => {
  const original = {
    ...defaultPreferences,
    onboarded: true,
    theme: 'dark' as const,
    units: 'imperial' as const,
  };
  await page.addInitScript(
    ({ key, value }) => localStorage.setItem(key, JSON.stringify(value)),
    { key: PREFERENCES_KEY, value: original },
  );
  await page.goto('/settings');
  await expect(
    page.getByRole('combobox', { name: 'Appearance', exact: true }),
  ).toHaveValue('dark');
  expect(await storedPreferences(page)).toEqual(original);
  expect(
    await page.evaluate((key) => localStorage.getItem(key), PREFERENCES_KEY),
  ).toBeNull();
  await page.reload();
  await expect(
    page.getByRole('combobox', { name: 'Preferred units', exact: true }),
  ).toHaveValue('imperial');
});

test('catalog and custom-food screens are accessible at the required sizes', async ({
  page,
}, testInfo) => {
  await openSearch(page);
  await installStarter(page);
  await query(page, 'chickpeas');
  let result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(result.violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `docs/screenshots/search-${testInfo.project.name}.png`,
    fullPage: true,
    animations: 'disabled',
  });
  await page
    .getByRole('button', { name: 'Create custom food', exact: true })
    .click();
  result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(result.violations).toEqual([]);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(result.violations).toEqual([]);
  await page.keyboard.press('Escape');
  result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(result.violations).toEqual([]);
  await page.screenshot({
    path: `docs/screenshots/search-dark-${testInfo.project.name}.png`,
    fullPage: true,
    animations: 'disabled',
  });
  await openBanana(page);
  result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(result.violations).toEqual([]);
  await page.screenshot({
    path: `docs/screenshots/food-detail-dark-${testInfo.project.name}.png`,
    fullPage: false,
    animations: 'disabled',
  });
});

test('measures warm search and import latency on the real full catalog', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'desktop',
    'Performance sample uses the stated desktop viewport.',
  );
  const started = performance.now();
  await openSearch(page);
  await installStarter(page);
  const starterImportMs = performance.now() - started;
  const starterDatabaseImportMs = await page.evaluate(
    () =>
      performance
        .getEntriesByName('nutrilens:catalog-import:usda-starter')
        .at(-1)?.duration ?? null,
  );
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Install pack', exact: true }).click();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Catalog installed on this device' }),
  ).toBeVisible({ timeout: 20000 });
  const fnddsDatabaseImportMs = await page.evaluate(
    () =>
      performance.getEntriesByName('nutrilens:catalog-import:usda-fndds').at(-1)
        ?.duration ?? null,
  );
  await page.goto('/search');
  await expect(
    page.getByRole('status').filter({
      hasText: `${(starterManifest.count + index.packs[1]!.count).toLocaleString()} foods found`,
    }),
  ).toBeVisible();
  const metrics = await page.evaluate(async () => {
    const panel = document.querySelector<HTMLElement>(
      '[aria-label="Local food search"]',
    )!;
    const input = document.querySelector<HTMLInputElement>(
      'input[type="search"]',
    )!;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!;
    const samples: {
      query: string;
      workerMs: number;
      interactionMs: number;
    }[] = [];
    for (const query of [
      'banana',
      'chickpeas',
      'rice cooked',
      'eggplant',
      'milk whole',
      'lentils',
      'oats',
      'tomatoes',
      'olive oil',
      'yogurt',
      'tofu',
      'salmon',
    ]) {
      const start = performance.now();
      const finished = new Promise<void>((resolve) => {
        const observer = new MutationObserver(() => {
          if (
            panel.dataset.resultQuery === query &&
            panel.dataset.searching === 'false'
          ) {
            observer.disconnect();
            resolve();
          }
        });
        observer.observe(panel, {
          attributes: true,
          subtree: true,
          childList: true,
        });
      });
      setter.call(input, query);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await finished;
      samples.push({
        query,
        workerMs: Number(panel.dataset.searchMs),
        interactionMs: performance.now() - start,
      });
    }
    const p95 = (values: number[]) =>
      [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1]!;
    return {
      samples,
      p95WorkerMs: p95(samples.map((item) => item.workerMs)),
      p95InteractionMs: p95(samples.map((item) => item.interactionMs)),
      indexMs: Number(panel.dataset.indexMs),
      browser: navigator.userAgent,
      hardwareConcurrency: navigator.hardwareConcurrency,
    };
  });
  const evidence = {
    browserVersion: page.context().browser()?.version(),
    catalogCount: starterManifest.count + index.packs[1]!.count,
    starterImportAndNavigationMs: starterImportMs,
    starterDatabaseImportMs,
    fnddsDatabaseImportMs,
    ...metrics,
  };
  await testInfo.attach('catalog-performance.json', {
    body: JSON.stringify(evidence, null, 2),
    contentType: 'application/json',
  });
  const { writeFile } = await import('node:fs/promises');
  await writeFile(
    'docs/catalog-performance-phase6.json',
    JSON.stringify(evidence, null, 2) + '\n',
  );
  expect(metrics.p95WorkerMs).toBeLessThan(300);
});
