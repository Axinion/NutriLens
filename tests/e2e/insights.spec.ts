import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import rawFoods from '../../fixtures/usda/foods.json' with { type: 'json' };
import { defaultPreferences, PREFERENCES_KEY } from '../../src/lib/preferences';
import type { Preferences } from '../../src/lib/preferences';
import type { Food, NutrientId, Nutrients } from '../../src/data/models';
import type { RecipeRevision } from '../../src/data/recipe-models';
import type {
  DiaryEntry,
  GoalProfile,
  NutrientGoal,
} from '../../src/data/diary-models';
import { databaseCounts, storedRecords } from './database-helpers';

const date = '2026-03-08';
const banana = rawFoods.find((food) => food.id === 'usda:173944') as Food;
const chickpeas = rawFoods.find((food) => food.id === 'usda:173757') as Food;
const ids = Object.keys(banana.nutrients) as NutrientId[];
const unknown = () =>
  Object.fromEntries(ids.map((id) => [id, null])) as Nutrients;
// Native IndexedDB fixtures are independent of application math and never bundled.
function createEntry(
  food: Food,
  destination: {
    localDate: string;
    meal: 'lunch' | 'breakfast' | 'dinner';
    grams: number;
  },
): DiaryEntry {
  return {
    id: crypto.randomUUID(),
    revision: crypto.randomUUID(),
    schemaVersion: 1,
    ...destination,
    originalTimezone: 'America/Chicago',
    foodId: food.id,
    displayNameSnapshot: food.name,
    foodSnapshot: food,
    portionSnapshot: null,
    nutrientSnapshot: Object.fromEntries(
      ids.map((id) => [
        id,
        food.nutrients[id] === null
          ? null
          : (food.nutrients[id]! * destination.grams) / 100,
      ]),
    ) as Nutrients,
    sourceVersion: food.release,
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-01T00:00:00Z',
  };
}
function createRecipeEntry(
  recipe: RecipeRevision,
  destination: { localDate: string; meal: 'dinner'; grams: number },
): DiaryEntry {
  // This one fixture has 100g source + 100g unknown, 400g cooked yield.
  const source = recipe.ingredients[0]!.foodSnapshot!;
  return {
    id: crypto.randomUUID(),
    revision: crypto.randomUUID(),
    schemaVersion: 2,
    ...destination,
    originalTimezone: 'America/Chicago',
    foodId: `recipe:${recipe.recipeId}`,
    recipeId: recipe.recipeId,
    recipeSnapshot: recipe,
    displayNameSnapshot: recipe.name,
    foodSnapshot: null,
    portionSnapshot: null,
    nutrientSnapshot: unknown(),
    knownSubtotalSnapshot: Object.fromEntries(
      ids.map((id) => [
        id,
        source.nutrients[id] === null ? null : source.nutrients[id]! / 4,
      ]),
    ) as Nutrients,
    coverageSnapshot: Object.fromEntries(
      ids.map((id) => [id, source.nutrients[id] === null ? 0 : 0.5]),
    ) as Record<NutrientId, number>,
    sourceVersion: recipe.id,
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-01T00:00:00Z',
  };
}
const goal = (min = 70): NutrientGoal => ({
  kind: 'minimum',
  min,
  max: null,
  upperLimit: null,
  source: 'manual',
  referenceVersion: null,
  referenceUrl: null,
});
const profile = (
  min = 70,
  effectiveFrom = '2026-03-01',
  sequence = 1,
): GoalProfile => ({
  id: crypto.randomUUID(),
  sequence,
  effectiveFrom,
  createdAt: '2026-03-01T00:00:00Z',
  goals: { '1003': goal(min) },
  referenceContext: null,
});
function synthetic(protein: string | null = '20'): Food {
  const sourceId = crypto.randomUUID(),
    nutrients = {
      ...unknown(),
      '1003': protein === null ? null : Number(protein),
      '1093': 0,
    };
  return {
    id: `custom:${sourceId}`,
    sourceId,
    provider: 'custom',
    dataset: 'custom',
    release: 'test-only',
    name: 'Synthetic insight fixture — isolated tests only',
    aliases: [],
    brand: null,
    category: 'Test fixture',
    preparation: [],
    basis: 'per100g',
    nutrients,
    portions: [],
    originalLabel: { basis: 'per100g', basisGrams: 100, nutrients },
    evidence: { diet: 'unknown', allergens: 'unknown' },
    provenance: {
      publisher: 'Synthetic isolated test fixture',
      url: '',
      archiveSha256: null,
      retrievedAt: '2026-03-01T00:00:00Z',
      sourceNutrientIds: {},
      notes: ['Not production food data'],
      publicationDate: 'test-only',
    },
  };
}
const fixture = () =>
  [60, 80, 70].map((value, index) =>
    createEntry(synthetic(String(value)), {
      localDate: `2026-03-0${index + 2}`,
      meal: 'lunch',
      grams: 100,
    }),
  );
async function boot(page: Page, preferences: Partial<Preferences> = {}) {
  await page.addInitScript(
    ({ key, value, date }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(value));
      sessionStorage.setItem('nutrilens.selected-date', date);
    },
    {
      key: PREFERENCES_KEY,
      value: {
        ...defaultPreferences,
        onboarded: true,
        targetsEnabled: true,
        ...preferences,
      },
      date,
    },
  );
  await page.goto('/insights');
  await expect(page.getByTestId('insight-denominator')).toHaveText(
    '0 of 7 complete',
  );
}
async function seed(
  page: Page,
  entries: DiaryEntry[],
  profiles: GoalProfile[] = [profile()],
  completed = entries.map((entry) => entry.localDate),
) {
  await page.evaluate(
    ({ entries, profiles, completed }) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('nutrilens-local');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result,
            tx = db.transaction(
              ['diaryEntries', 'goalProfiles', 'dayStatuses'],
              'readwrite',
            );
          for (const entry of entries)
            tx.objectStore('diaryEntries').put(entry);
          for (const profile of profiles)
            tx.objectStore('goalProfiles').put(profile);
          for (const localDate of completed)
            tx.objectStore('dayStatuses').put({
              localDate,
              status: 'complete',
              updatedAt: '2026-03-01T00:00:00Z',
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
    { entries, profiles, completed },
  );
  await page.reload();
}
async function applyRange(page: Page, start: string, end: string) {
  await page.getByLabel('Range start', { exact: true }).fill(start);
  await page.getByLabel('Range end', { exact: true }).fill(end);
  await page.getByRole('button', { name: 'Apply range', exact: true }).click();
}
const daily = (page: Page) =>
  page.getByRole('region', { name: 'Daily insight data', exact: true });

test('completed-day averages use 3/7 with visible arithmetic, unknowns and no external requests or writes', async ({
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
  await seed(page, fixture());
  const before = await databaseCounts(page);
  await expect(page.getByTestId('insight-denominator')).toHaveText(
    '3 of 7 complete',
  );
  await expect(page.getByTestId('insight-average')).toHaveText('70 g');
  await expect(
    page.getByText(
      'Recorded total average: 210 g ÷ 3. No calendar-day extrapolation.',
    ),
  ).toBeVisible();
  await expect(
    page.getByText(/Recorded average 70 g − 70 g = 0 g/),
  ).toBeVisible();
  await expect(daily(page).getByRole('row')).toHaveCount(8);
  await expect(daily(page).getByText('Unlogged', { exact: true })).toHaveCount(
    4,
  );
  await expect(
    daily(page).getByText('Not logged', { exact: true }),
  ).toHaveCount(4);
  await page.getByLabel('Nutrient to explore').selectOption('1087');
  await expect(page.getByTestId('insight-average')).toHaveText('Unavailable');
  await expect(page.getByTestId('insight-coverage')).toHaveText('0%');
  await expect(
    daily(page).getByText('Insufficient information', { exact: true }),
  ).toHaveCount(7);
  await page.reload();
  await expect(page.getByTestId('insight-average')).toHaveText('70 g');
  expect(await databaseCounts(page)).toEqual(before);
  expect(external).toEqual([]);
});

test('daily, 30-day, custom and calendar weeks navigate, validate and persist week start', async ({
  page,
}) => {
  await boot(page);
  await page.getByRole('button', { name: 'Daily', exact: true }).click();
  await expect(page.getByTestId('insight-denominator')).toHaveText(
    '0 of 1 complete',
  );
  await page.getByRole('button', { name: '30 days', exact: true }).click();
  await expect(page.getByLabel('Range start')).toHaveValue('2026-02-07');
  await page.getByRole('button', { name: 'Previous insight period' }).click();
  await expect(page.getByLabel('Range end')).toHaveValue('2026-02-06');
  await page.getByRole('button', { name: 'Next insight period' }).click();
  await page.getByRole('button', { name: 'Diary week · Mon start' }).click();
  await expect(page.getByLabel('Range start')).toHaveValue('2026-03-02');
  await page
    .getByRole('link', { name: 'Week start & target settings' })
    .click();
  await page.getByLabel('Week starts on').selectOption('sunday');
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await expect(
    page.getByText('Your preferences are saved on this device.'),
  ).toBeVisible();
  await page.goto('/insights');
  await page.getByRole('button', { name: 'Diary week · Sun start' }).click();
  await expect(page.getByLabel('Range start')).toHaveValue('2026-03-08');
  await expect(page.getByLabel('Range end')).toHaveValue('2026-03-14');
  await applyRange(page, '2026-04-01', '2026-03-01');
  await expect(page.getByRole('alert')).toContainText(
    'Choose valid dates in order',
  );
  await applyRange(page, '2024-01-01', '2025-01-01');
  await expect(page.getByRole('alert')).toContainText('at most 366 days');
  await applyRange(page, '2100-12-31', '2100-12-31');
  await expect(
    page.getByRole('button', { name: 'Next insight period' }),
  ).toBeDisabled();
  await applyRange(page, '1900-01-01', '1900-01-01');
  await expect(
    page.getByRole('button', { name: 'Previous insight period' }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Ending today' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Diary week · Sun start' }),
  ).toBeVisible();
});

test('historical revisions, upper bounds and disabled target/calorie controls are respected', async ({
  page,
}) => {
  await boot(page, { showCalories: true });
  const entries = fixture();
  const first = profile(50),
    second = profile(90, '2026-03-03', 2);
  second.goals['1003'] = { ...goal(70), kind: 'range', max: 75 };
  await seed(page, entries, [first, second, profile(100, '2026-12-17', 3)]);
  const firstRow = daily(page)
    .getByRole('row')
    .filter({ hasText: 'Mar 2, 2026' });
  const secondRow = daily(page)
    .getByRole('row')
    .filter({ hasText: 'Mar 3, 2026' });
  await expect(firstRow).toContainText('Selected aim 50 g');
  await expect(secondRow).toContainText('Above selected upper target');
  await expect(secondRow).toContainText('revision 2');
  await expect(
    page.getByText(/Average selected lower bound: 63.33 g/),
  ).toBeVisible();
  await page.getByLabel('Nutrient to explore').selectOption('1008');
  await expect(
    page.getByRole('img', { name: /Energy by diary day/ }),
  ).toBeVisible();
  await page.goto('/settings');
  await page.getByRole('checkbox', { name: /^Show calories/ }).uncheck();
  await page
    .getByRole('checkbox', { name: /Save my own daily targets/ })
    .uncheck();
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await expect(
    page.getByText('Your preferences are saved on this device.'),
  ).toBeVisible();
  await page.goto('/insights');
  await expect(
    page
      .getByLabel('Nutrient to explore')
      .getByRole('option', { name: /Energy/ }),
  ).toHaveCount(0);
  await expect(
    page.getByText(/Target comparisons are turned off. You can keep exploring/),
  ).toBeVisible();
  await expect(
    daily(page).getByText('Comparisons off', { exact: true }),
  ).toHaveCount(7);
  await expect(
    page.getByText(
      'Energy distribution is hidden with calories. You can enable “Show calories” in Settings.',
    ),
  ).toBeVisible();
  expect(await storedRecords(page, 'goalProfiles')).toHaveLength(3);
});

test('recipe coverage, known zero, nutrient-unknown days and optional partial amounts stay distinct', async ({
  page,
}) => {
  await boot(page, { showCalories: true });
  const source = synthetic('20');
  const recipe = createRecipeEntry(
    {
      id: crypto.randomUUID(),
      recipeId: crypto.randomUUID(),
      number: 1,
      name: 'Synthetic partial recipe — tests only',
      notes: '',
      finalYieldGrams: 400,
      servingCount: 4,
      createdAt: '2026-03-01T00:00:00Z',
      calculationVersion: 1,
      ingredients: [
        {
          id: crypto.randomUUID(),
          name: source.name,
          foodSnapshot: source,
          grams: 100,
        },
        {
          id: crypto.randomUUID(),
          name: 'Unknown ingredient — tests only',
          foodSnapshot: null,
          grams: 100,
        },
      ],
    },
    { localDate: '2026-03-02', meal: 'dinner', grams: 100 },
  );
  const partial = createEntry(banana, {
    localDate: '2026-03-03',
    meal: 'breakfast',
    grams: 100,
  });
  await seed(page, [recipe, partial], [profile()], [recipe.localDate]);
  await expect(page.getByTestId('insight-average')).toHaveText('5 g');
  await expect(page.getByTestId('insight-coverage')).toHaveText('50%');
  await expect(
    page.getByText(
      'Known subtotal average: 5 g ÷ 1. No calendar-day extrapolation.',
    ),
  ).toBeVisible();
  await expect(
    daily(page).getByText('5 g known subtotal', { exact: true }),
  ).toBeVisible();
  await expect(
    daily(page).getByText('Partial · hidden', { exact: true }),
  ).toBeVisible();
  await page.getByRole('checkbox', { name: /Show partial days/ }).check();
  await expect(daily(page).getByText('1.09 g', { exact: true })).toBeVisible();
  await expect(page.getByTestId('insight-denominator')).toHaveText(
    '1 of 7 complete',
  );
  await expect(
    page.getByText(/Insufficient information: complete macro data/),
  ).toBeVisible();
  await page.getByLabel('Nutrient to explore').selectOption('1093');
  await expect(page.getByTestId('insight-average')).toHaveText('0 mg');
  await expect(page.getByTestId('insight-coverage')).toHaveText('50%');
  await page.getByLabel('Nutrient to explore').selectOption('1087');
  await expect(page.getByTestId('insight-average')).toHaveText('Unavailable');
});

test('live insights update when a diary edit reopens a complete day in another tab', async ({
  page,
  context,
}) => {
  await boot(page);
  const entry = createEntry(banana, {
    localDate: date,
    meal: 'breakfast',
    grams: 100,
  });
  await seed(page, [entry]);
  await expect(page.getByTestId('insight-denominator')).toHaveText(
    '1 of 7 complete',
  );
  const editor = await context.newPage();
  await editor.addInitScript(
    (date) => sessionStorage.setItem('nutrilens.selected-date', date),
    date,
  );
  await editor.goto('/diary');
  await editor.getByRole('button', { name: 'Edit entry', exact: true }).click();
  const dialog = editor.getByRole('dialog');
  await dialog.getByLabel('Diary weight (g)', { exact: true }).fill('50');
  await dialog
    .getByRole('button', { name: 'Save entry changes', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('insight-denominator')).toHaveText(
    '0 of 7 complete',
  );
  await expect(page.getByTestId('insight-average')).toHaveText('Unavailable');
  await editor
    .getByRole('button', { name: 'Mark day complete', exact: true })
    .click();
  await expect(page.getByTestId('insight-denominator')).toHaveText(
    '1 of 7 complete',
  );
  await expect(page.getByTestId('insight-average')).toHaveText('0.55 g');
  await editor.close();
});

test('real USDA insights are accessible in both themes with chart tables, keyboard and responsive screenshots', async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await boot(page, { showCalories: true });
  const entries = Array.from({ length: 7 }, (_, index) =>
    createEntry(index % 2 ? chickpeas : banana, {
      localDate: `2026-03-0${index + 2}`,
      meal: 'lunch',
      grams: 100 + index * 20,
    }),
  );
  await seed(
    page,
    entries,
    [profile(10)],
    entries.slice(0, 5).map((entry) => entry.localDate),
  );
  await expect(page.getByTestId('insight-denominator')).toHaveText(
    '5 of 7 complete',
  );
  await page.getByRole('checkbox', { name: /Show partial days/ }).check();
  await expect(
    page.getByRole('img', { name: /Protein by diary day/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('table', {
      name: 'Approximate share of macro-derived energy',
    }),
  ).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const theme of ['light', 'dark']) {
    await page.evaluate((theme) => {
      document.documentElement.dataset.theme = theme;
      document.documentElement.style.colorScheme = theme;
    }, theme);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(results.violations).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.getByLabel('Range start').focus();
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({
      path: `docs/screenshots/insights-${theme}-${testInfo.project.name}.png`,
      fullPage: true,
      animations: 'disabled',
    });
  }
  const plot = page.getByRole('region', {
    name: 'Protein chart; scroll for the full date range',
    exact: true,
  });
  await plot.focus();
  await page.keyboard.press('ArrowRight');
  await expect(plot).toBeFocused();
  await daily(page).focus();
  await page.keyboard.press('ArrowRight');
  await expect(daily(page)).toBeFocused();
  await page.getByRole('link', { name: 'Read data table ↓' }).click();
  await expect(page.locator('#daily-insight-data')).toBeFocused();
  await daily(page).getByRole('link', { name: 'Mar 2, 2026' }).click();
  await expect(
    page.getByLabel('Choose diary date', { exact: true }),
  ).toHaveValue('2026-03-02');
  expect(errors).toEqual([]);
});

test('corrupt snapshots produce a recoverable read error and preserve every stored record', async ({
  page,
}) => {
  await boot(page);
  const entries = [
    createEntry(banana, { localDate: date, meal: 'lunch', grams: 100 }),
  ];
  await seed(page, entries);
  await seed(
    page,
    [{ ...entries[0]!, nutrientSnapshot: {} } as DiaryEntry],
    [],
  );
  await expect(page.getByRole('alert')).toContainText(
    'Stored diary records have been preserved',
  );
  await expect(page.getByTestId('insight-average')).toHaveCount(0);
  expect(
    (await storedRecords<DiaryEntry>(page, 'diaryEntries'))[0]!
      .nutrientSnapshot,
  ).toEqual({});
  // Fix the test-injected corruption without reloading, then exercise explicit retry.
  await page.evaluate(
    (entry) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('nutrilens-local');
        request.onsuccess = () => {
          const db = request.result,
            tx = db.transaction('diaryEntries', 'readwrite');
          tx.objectStore('diaryEntries').put(entry);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    entries[0]!,
  );
  await page.getByRole('button', { name: 'Retry insights' }).click();
  await expect(page.getByTestId('insight-average')).toHaveText('1.09 g');
  expect(await storedRecords(page, 'diaryEntries')).toEqual(entries);
});
