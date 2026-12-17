import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { defaultPreferences, PREFERENCES_KEY } from '../../src/lib/preferences';
import type { DiaryEntry, GoalProfile } from '../../src/data/diary-models';
import { databaseCounts, storedRecords } from './database-helpers';

async function boot(page: Page, path = '/diary') {
  await page.addInitScript(
    ({ key, value }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(value));
    },
    { key: PREFERENCES_KEY, value: { ...defaultPreferences, onboarded: true } },
  );
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}
async function chooseDate(page: Page, date = '2026-03-08') {
  await page.getByLabel('Choose diary date', { exact: true }).fill(date);
  await expect(
    page.getByRole('status').filter({ hasText: 'Reading your diary' }),
  ).toHaveCount(0);
}
async function install(page: Page) {
  await page.goto('/search');
  await page
    .getByRole('button', { name: 'Install pack', exact: true })
    .first()
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: '8,227 foods found' }),
  ).toBeVisible({ timeout: 20000 });
}
async function createLabel(
  page: Page,
  name = 'E2E arithmetic label — synthetic test input',
) {
  await page.goto('/search');
  await page
    .getByRole('button', { name: 'Create custom food', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Food name', { exact: true }).fill(name);
  await dialog.getByLabel('Protein', { exact: true }).fill('20');
  await dialog.getByLabel('Sodium', { exact: true }).fill('0');
  await dialog
    .getByRole('button', { name: 'Save custom food', exact: true })
    .click();
  await expect(
    page.getByRole('dialog').getByRole('heading', { name, exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  return name;
}
async function add(
  page: Page,
  name: string,
  grams: string,
  meal = 'breakfast',
) {
  await page
    .getByRole('button', { name: `Add food to ${meal}`, exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox', { name: 'Find food to log' }).fill(name);
  await dialog
    .getByRole('list', { name: 'Foods to log' })
    .getByRole('button')
    .filter({ hasText: name })
    .first()
    .click();
  await dialog.getByLabel('Diary weight (g)', { exact: true }).fill(grams);
  await dialog
    .getByRole('button', { name: 'Confirm add to diary', exact: true })
    .click();
  await expect(dialog).toBeHidden();
}
async function dismissNotice(page: Page) {
  const button = page.getByRole('button', { name: 'Dismiss diary notice' });
  if (await button.count()) await button.click();
}
async function setupLabel(page: Page) {
  await boot(page);
  const name = await createLabel(page);
  await page.goto('/diary');
  await chooseDate(page);
  return name;
}
async function setManualTarget(page: Page, effective: string, value: string) {
  await page
    .getByLabel('Targets effective from', { exact: true })
    .fill(effective);
  await page
    .getByLabel('Nutrient target', { exact: true })
    .selectOption('1003');
  await page.getByLabel('Target lower or aim', { exact: true }).fill(value);
  await page
    .getByRole('button', { name: 'Set target in preview', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Save target profile', exact: true })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Target profile saved' }),
  ).toBeVisible();
}

test('real USDA logging persists offline, scales portions, edits, deletes and undoes', async ({
  page,
}) => {
  const external: string[] = [];
  await page.route('**/*', async (route) => {
    if (new URL(route.request().url()).hostname === 'localhost')
      await route.continue();
    else {
      external.push(route.request().url());
      await route.abort();
    }
  });
  await boot(page);
  await install(page);
  await page.goto('/diary');
  await chooseDate(page);
  await add(page, 'Bananas, raw', '100');
  await add(page, 'Bananas, raw', '50', 'lunch');
  await expect(page.getByTestId('daily-protein')).toContainText('1.64');
  await page
    .getByRole('button', { name: 'Mark day complete', exact: true })
    .click();
  await expect(page.getByText('Complete day', { exact: true })).toBeVisible();
  await dismissNotice(page);
  await page.reload();
  await expect(
    page.getByLabel('Choose diary date', { exact: true }),
  ).toHaveValue('2026-03-08');
  await expect(page.getByTestId('daily-protein')).toContainText('1.64');
  const breakfast = page.getByRole('region', {
    name: 'Breakfast',
    exact: true,
  });
  await breakfast
    .getByRole('button', { name: 'Edit entry', exact: true })
    .click();
  await page
    .getByRole('dialog')
    .getByLabel('Diary weight (g)', { exact: true })
    .fill('150');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Save entry changes', exact: true })
    .click();
  await expect(page.getByTestId('daily-protein')).toContainText('2.18');
  await expect(page.getByText('Partial day', { exact: true })).toBeVisible();
  await dismissNotice(page);
  await breakfast
    .getByRole('button', { name: 'Delete entry', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Confirm delete entry', exact: true })
    .click();
  await expect(page.getByTestId('daily-protein')).toContainText('0.55');
  await page
    .getByRole('button', { name: 'Undo last diary change', exact: true })
    .click();
  await expect(page.getByTestId('daily-protein')).toContainText('2.18');
  const records = await storedRecords<DiaryEntry>(page, 'diaryEntries');
  expect(records).toHaveLength(2);
  expect(records.every((entry) => entry.foodId === 'usda:173944')).toBe(true);
  const originalTimezone = records[0]!.originalTimezone;
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTimezoneOverride', {
    timezoneId: 'Pacific/Auckland',
  });
  await page.reload();
  expect(
    (await storedRecords<DiaryEntry>(page, 'diaryEntries'))[0]!
      .originalTimezone,
  ).toBe(originalTimezone);
  await expect(
    page.getByLabel('Choose diary date', { exact: true }),
  ).toHaveValue('2026-03-08');
  await session.detach();
  expect(external).toEqual([]);
});

test('custom food edits and deletion do not change diary history or quick re-log snapshots', async ({
  page,
}) => {
  const name = await setupLabel(page);
  await add(page, name, '100');
  await add(page, name, '50', 'lunch');
  await expect(page.getByTestId('daily-protein')).toContainText('30');
  await dismissNotice(page);
  await page.goto('/search');
  await page.getByRole('searchbox', { name: 'Search local foods' }).fill(name);
  await page
    .getByRole('list', { name: 'Food search results' })
    .getByRole('button')
    .filter({ hasText: name })
    .click();
  await page
    .getByRole('button', { name: 'Edit custom food', exact: true })
    .click();
  const editor = page.getByRole('dialog').filter({
    has: page.getByRole('heading', {
      name: 'Edit your custom food',
      exact: true,
    }),
  });
  await editor.getByLabel('Protein', { exact: true }).fill('40');
  await editor
    .getByRole('button', { name: 'Save food changes', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Delete custom food', exact: true })
    .click();
  await page.getByRole('button', { name: 'Delete food', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Custom food deleted.' }),
  ).toBeVisible();
  await page.goto('/diary');
  await expect(page.getByTestId('daily-protein')).toContainText('30');
  const lunch = page.getByRole('region', { name: 'Lunch', exact: true });
  await lunch.getByRole('button', { name: 'Log again', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Confirm add to diary', exact: true })
    .click();
  await expect(page.getByTestId('daily-protein')).toContainText('40');
  const records = await storedRecords<DiaryEntry>(page, 'diaryEntries');
  expect(records).toHaveLength(3);
  expect(
    records.every(
      (entry) =>
        entry.schemaVersion === 1 &&
        entry.foodSnapshot.nutrients['1003'] === 20,
    ),
  ).toBe(true);
  expect((await databaseCounts(page)).foods).toBe(0);
  await dismissNotice(page);
  await page.locator('.daily-nutrients > summary').click();
  const sodium = page.getByRole('row').filter({
    has: page.getByRole('rowheader', { name: 'Sodium', exact: true }),
  });
  await expect(sodium).toContainText('0 mg');
  const calcium = page.getByRole('row').filter({
    has: page.getByRole('rowheader', { name: 'Calcium', exact: true }),
  });
  await expect(calcium).toContainText('Unavailable');
  await expect(calcium).toContainText('0%');
});

test('copy meal/day requires an explicit destination, appends groups, and supports undo', async ({
  page,
}) => {
  const name = await setupLabel(page);
  await add(page, name, '100');
  await add(page, name, '50', 'dinner');
  await dismissNotice(page);
  await page.getByRole('button', { name: 'Copy day', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('button', { name: 'Confirm copy', exact: true }),
  ).toBeDisabled();
  await dialog
    .getByLabel('Destination date', { exact: true })
    .fill('1800-01-01');
  await expect(
    dialog.getByRole('button', { name: 'Confirm copy', exact: true }),
  ).toBeDisabled();
  await expect(
    dialog.getByRole('heading', { name: 'Copy day', exact: true }),
  ).toBeVisible();
  await dialog
    .getByLabel('Destination date', { exact: true })
    .fill('2026-03-09');
  await dialog
    .getByRole('button', { name: 'Confirm copy', exact: true })
    .click();
  await expect(
    page.getByLabel('Choose diary date', { exact: true }),
  ).toHaveValue('2026-03-09');
  await expect(page.getByTestId('daily-protein')).toContainText('30');
  expect((await databaseCounts(page)).diaryEntries).toBe(4);
  await page
    .getByRole('button', { name: 'Undo last diary change', exact: true })
    .click();
  await expect(page.getByText('Unlogged day', { exact: true })).toBeVisible();
  expect((await databaseCounts(page)).diaryEntries).toBe(2);
  await dismissNotice(page);
  await chooseDate(page, '2026-03-08');
  await page
    .getByRole('button', { name: 'Copy breakfast', exact: true })
    .click();
  await dialog
    .getByLabel('Destination date', { exact: true })
    .fill('2026-03-09');
  await dialog
    .getByLabel('Destination meal', { exact: true })
    .selectOption('snacks');
  await dialog
    .getByRole('button', { name: 'Confirm copy', exact: true })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'Snacks', exact: true })
      .getByRole('list', { name: 'Snacks entries' }),
  ).toContainText(name);
  await expect(page.getByTestId('daily-protein')).toContainText('20');
});

test('historical targets use effective dates and analysis/calories can be disabled', async ({
  page,
}) => {
  const name = await setupLabel(page);
  await add(page, name, '100');
  await dismissNotice(page);
  await page.goto('/settings');
  await page
    .getByRole('checkbox', { name: /Save my own daily targets/ })
    .check();
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await setManualTarget(page, '2026-03-01', '70');
  await setManualTarget(page, '2026-04-01', '90');
  expect(await storedRecords<GoalProfile>(page, 'goalProfiles')).toHaveLength(
    2,
  );
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Your preferences are saved on this device.' }),
  ).toBeVisible();
  await page.goto('/diary');
  await chooseDate(page);
  await expect(page.getByTestId('daily-protein')).toContainText(
    'Selected aim 70 g',
  );
  await chooseDate(page, '2026-04-02');
  await expect(page.getByTestId('daily-protein')).toContainText(
    'Selected aim 90 g',
  );
  await page.goto('/settings');
  await page
    .getByRole('checkbox', { name: /Save my own daily targets/ })
    .uncheck();
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Your preferences are saved on this device.' }),
  ).toBeVisible();
  await page.goto('/diary');
  await chooseDate(page);
  await expect(page.getByTestId('daily-protein')).toContainText(
    'Target comparisons off',
  );
  await expect(
    page.getByRole('heading', { name: 'Calories', exact: true }),
  ).toHaveCount(0);
  expect(await storedRecords<GoalProfile>(page, 'goalProfiles')).toHaveLength(
    2,
  );
});

test('adult references require context and retain versioned aim/UL values', async ({
  page,
}) => {
  await boot(page, '/settings');
  await page
    .locator('summary')
    .filter({ hasText: 'Optional adult DRI references' })
    .click();
  const apply = page.getByRole('button', {
    name: 'Use reviewed references in preview',
    exact: true,
  });
  await expect(apply).toBeDisabled();
  await page
    .getByLabel('Reference age band', { exact: true })
    .selectOption('19-50');
  await expect(apply).toBeDisabled();
  await page
    .getByLabel('Reference life stage', { exact: true })
    .selectOption('unsupported');
  await expect(apply).toBeDisabled();
  await page
    .getByLabel('Reference life stage', { exact: true })
    .selectOption('general-adult');
  await apply.click();
  await page
    .getByLabel('Reference life stage', { exact: true })
    .selectOption('unsupported');
  await expect(page.locator('.goal-preview')).toContainText('No targets');
  await page
    .getByLabel('Reference life stage', { exact: true })
    .selectOption('general-adult');
  await apply.click();
  await page
    .getByLabel('Targets effective from', { exact: true })
    .fill('2026-03-01');
  await page
    .getByRole('button', { name: 'Save target profile', exact: true })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Target profile saved' }),
  ).toBeVisible();
  const profiles = await storedRecords<GoalProfile>(page, 'goalProfiles');
  expect(profiles).toHaveLength(1);
  expect(profiles[0]!.goals['1087']?.min).toBe(1000);
  expect(profiles[0]!.goals['1087']?.upperLimit).toBe(2500);
  expect(profiles[0]!.goals['1114']?.min).toBe(15);
  expect(profiles[0]!.goals['1114']?.referenceVersion).toContain('NASEM-2011');
});

test('failed diary writes keep previous state and allow a successful retry', async ({
  page,
}) => {
  const name = await setupLabel(page);
  await page
    .getByRole('button', { name: 'Add food to breakfast', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('searchbox').fill(name);
  await dialog
    .getByRole('list', { name: 'Foods to log' })
    .getByRole('button')
    .filter({ hasText: name })
    .click();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.add;
    Object.assign(window, {
      restoreDiary: () => {
        IDBObjectStore.prototype.add = original;
      },
    });
    IDBObjectStore.prototype.add = function (
      ...args: Parameters<typeof original>
    ) {
      if (this.name === 'diaryEntries')
        throw new DOMException('Test quota', 'QuotaExceededError');
      return original.apply(this, args);
    };
  });
  await dialog
    .getByRole('button', { name: 'Confirm add to diary', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toContainText('Entry was not saved');
  expect((await databaseCounts(page)).diaryEntries).toBe(0);
  await page.evaluate(() =>
    (window as unknown as { restoreDiary: () => void }).restoreDiary(),
  );
  await dialog
    .getByRole('button', { name: 'Confirm add to diary', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  expect((await databaseCounts(page)).diaryEntries).toBe(1);
});

test('concurrent tab edits are detected without overwriting the newer entry', async ({
  page,
  context,
}) => {
  const name = await setupLabel(page);
  await add(page, name, '100');
  await dismissNotice(page);
  const other = await context.newPage();
  await other.goto('http://localhost:5173/diary');
  await chooseDate(other);
  await other
    .getByRole('region', { name: 'Breakfast', exact: true })
    .getByRole('button', { name: 'Edit entry', exact: true })
    .click();
  await page
    .getByRole('region', { name: 'Breakfast', exact: true })
    .getByRole('button', { name: 'Edit entry', exact: true })
    .click();
  await page
    .getByRole('dialog')
    .getByLabel('Diary weight (g)', { exact: true })
    .fill('150');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Save entry changes', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await other
    .getByRole('dialog')
    .getByLabel('Diary weight (g)', { exact: true })
    .fill('50');
  await other
    .getByRole('dialog')
    .getByRole('button', { name: 'Save entry changes', exact: true })
    .click();
  await expect(other.getByRole('dialog').getByRole('alert')).toContainText(
    'another tab',
  );
  expect(
    (await storedRecords<DiaryEntry>(page, 'diaryEntries'))[0]!.grams,
  ).toBe(150);
  await other.close();
});

test('populated dashboard, diary and edit/copy dialogs are accessible in light/dark at each size', async ({
  page,
}, testInfo) => {
  await boot(page);
  await install(page);
  await page.goto('/diary');
  await chooseDate(page);
  await add(page, 'Bananas, raw', '150');
  await dismissNotice(page);
  async function accessible() {
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(results.violations).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  await accessible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: `docs/screenshots/diary-${testInfo.project.name}.png`,
    fullPage: true,
    animations: 'disabled',
  });
  await page
    .getByRole('region', { name: 'Breakfast', exact: true })
    .getByRole('button', { name: 'Edit entry', exact: true })
    .click();
  await accessible();
  await page.screenshot({
    path: `docs/screenshots/entry-editor-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
  await page.keyboard.press('Escape');
  await expect(
    page
      .getByRole('region', { name: 'Breakfast', exact: true })
      .getByRole('button', { name: 'Edit entry', exact: true }),
  ).toBeFocused();
  await page.getByRole('button', { name: 'Copy day', exact: true }).click();
  await accessible();
  await page.keyboard.press('Escape');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await accessible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: `docs/screenshots/diary-dark-${testInfo.project.name}.png`,
    fullPage: true,
    animations: 'disabled',
  });
  await page.goto('/');
  await accessible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: `docs/screenshots/dashboard-logged-dark-${testInfo.project.name}.png`,
    fullPage: true,
    animations: 'disabled',
  });
});

test('known label portions, favorites, recently logged and date/meal moves work', async ({
  page,
}) => {
  await boot(page, '/search');
  await page
    .getByRole('button', { name: 'Create custom food', exact: true })
    .click();
  let dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Food name', { exact: true })
    .fill('E2E documented serving — synthetic test input');
  await dialog
    .getByLabel('Nutrition label basis', { exact: true })
    .selectOption('perServing');
  await dialog
    .getByLabel('Weight of one label serving (g)', { exact: true })
    .fill('50');
  await dialog.getByLabel('Protein', { exact: true }).fill('10');
  await dialog
    .getByRole('button', { name: 'Save custom food', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Favorite food', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Favorited', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Log this food', exact: true })
    .click();
  dialog = page.getByRole('dialog').filter({
    has: page.getByRole('heading', {
      name: 'Log E2E documented serving — synthetic test input',
      exact: true,
    }),
  });
  await dialog.getByLabel('Entry date', { exact: true }).fill('2026-03-08');
  await dialog.getByLabel('Meal', { exact: true }).selectOption('snacks');
  await dialog
    .getByLabel('Diary portion unit', { exact: true })
    .selectOption({ label: '1 label serving (50 g)' });
  await dialog
    .getByLabel('Diary number of portions', { exact: true })
    .fill('2');
  await dialog
    .getByRole('button', { name: 'Confirm add to diary', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await page.keyboard.press('Escape');
  await page.goto('/diary');
  await expect(page.getByTestId('daily-protein')).toContainText('20');
  await dismissNotice(page);
  await page
    .getByRole('button', { name: 'Add food to breakfast', exact: true })
    .click();
  dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Choose food list', { exact: true })
    .selectOption('favorites');
  await expect(
    dialog.getByRole('list', { name: 'Foods to log' }),
  ).toContainText('E2E documented serving');
  await dialog
    .getByLabel('Choose food list', { exact: true })
    .selectOption('recent');
  await expect(
    dialog.getByRole('list', { name: 'Foods to log' }),
  ).toContainText('E2E documented serving');
  await page.keyboard.press('Escape');
  await page
    .getByRole('region', { name: 'Snacks', exact: true })
    .getByRole('button', { name: 'Edit entry', exact: true })
    .click();
  dialog = page.getByRole('dialog');
  await expect(
    dialog.getByLabel('Diary number of portions', { exact: true }),
  ).toHaveValue('2');
  await dialog
    .getByLabel('Diary number of portions', { exact: true })
    .fill('1.5');
  await dialog.getByLabel('Entry date', { exact: true }).fill('2026-03-09');
  await dialog.getByLabel('Meal', { exact: true }).selectOption('lunch');
  await dialog
    .getByRole('button', { name: 'Save entry changes', exact: true })
    .click();
  await expect(
    page.getByLabel('Choose diary date', { exact: true }),
  ).toHaveValue('2026-03-09');
  await expect(page.getByTestId('daily-protein')).toContainText('15');
  const records = await storedRecords<DiaryEntry>(page, 'diaryEntries');
  expect(records).toHaveLength(1);
  expect(records[0]!.grams).toBe(75);
  expect(records[0]!.portionSnapshot?.quantity).toBe(1.5);
  expect(records[0]!.meal).toBe('lunch');
  await chooseDate(page, '2026-03-08');
  await expect(page.getByText('Unlogged day', { exact: true })).toBeVisible();
});
