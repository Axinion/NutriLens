import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import rawFoods from '../../fixtures/usda/foods.json' with { type: 'json' };
import { coachEntry, coachFood, coachProfile } from '../../fixtures/coach';
import {
  defaultPreferences,
  PREFERENCES_KEY,
  type Preferences,
} from '../../src/lib/preferences';
import type { Food } from '../../src/data/models';
import type { DiaryEntry, GoalProfile } from '../../src/data/diary-models';
import { databaseCounts, storedRecords } from './database-helpers';
const date = '2026-03-08';
const banana = rawFoods.find((food) => food.id === 'usda:173944') as Food;
const chickpeas = rawFoods.find((food) => food.id === 'usda:173757') as Food;
async function boot(page: Page, preferences: Partial<Preferences> = {}) {
  await page.addInitScript(
    ({ key, preferences, date }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(preferences));
      sessionStorage.setItem('nutrilens.selected-date', date);
    },
    {
      key: PREFERENCES_KEY,
      preferences: {
        ...defaultPreferences,
        onboarded: true,
        targetsEnabled: true,
        ...preferences,
      },
      date,
    },
  );
  await page.goto('/coach');
  await expect(page.getByTestId('coach-empty-reason')).toBeVisible();
}
async function seed(
  page: Page,
  foods: Food[],
  entries: DiaryEntry[],
  profiles: GoalProfile[] = [coachProfile()],
  completed = entries.map((entry) => entry.localDate),
) {
  await page.evaluate(
    ({ foods, entries, profiles, completed }) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('nutrilens-local');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result,
            tx = db.transaction(
              ['foods', 'diaryEntries', 'dayStatuses', 'goalProfiles'],
              'readwrite',
            );
          for (const food of foods)
            tx.objectStore('foods').put({
              ...food,
              packId: food.provider === 'usda' ? 'usda-starter' : null,
            });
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
    { foods, entries, profiles, completed },
  );
  await page.reload();
}
async function synthetic(
  page: Page,
  preferences: Partial<Preferences> = {},
  cupGrams = 100,
) {
  await boot(page, preferences);
  const source = coachFood('logged source'),
    alternative = coachFood(
      'alternative',
      { '1003': 20, '1079': 6, '1093': 0 },
      cupGrams,
    ),
    entry = coachEntry(source);
  await seed(page, [source, alternative], [entry]);
  return {
    source,
    alternative,
    entry,
    card: page.getByRole('article', { name: alternative.name, exact: true }),
  };
}
async function filters(page: Page) {
  await page
    .getByRole('button', { name: 'Coach filters', exact: true })
    .click();
  return page.getByRole('dialog');
}
async function review(page: Page, food: Food) {
  await page
    .getByRole('button', { name: 'Review food evidence', exact: true })
    .click();
  await page
    .getByRole('searchbox', { name: 'Find food for review or comparison' })
    .fill(food.name);
  await page
    .getByRole('list', { name: 'Foods to log' })
    .getByRole('button')
    .filter({ hasText: food.name })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Review food evidence', exact: true }),
  ).toBeVisible();
  return page.getByRole('dialog');
}
async function confirm(page: Page) {
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('checkbox', { name: /I reviewed the portion/ })
    .check();
  await dialog
    .getByRole('button', { name: /Confirm (addition to|swap in) diary/ })
    .click();
  return dialog;
}

test('real USDA recommendations run offline, preserve source values, and require explicit addition confirmation', async ({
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
  const entry = coachEntry(banana);
  await seed(page, [banana, chickpeas], [entry]);
  const card = page.getByRole('article', { name: chickpeas.name, exact: true });
  await expect(card).toBeVisible();
  await expect(card).toContainText('USDA sr-legacy');
  const before = await storedRecords(page, 'diaryEntries');
  await card.getByRole('button', { name: 'Preview diary addition' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Append this food as a new entry');
  await dialog
    .getByRole('button', { name: 'Confirm addition to diary' })
    .click();
  expect(await storedRecords(page, 'diaryEntries')).toEqual(before);
  await dialog.getByLabel('Destination meal').selectOption('dinner');
  await confirm(page);
  await expect(dialog).toBeHidden();
  const saved = await storedRecords<DiaryEntry>(page, 'diaryEntries');
  expect(saved).toHaveLength(2);
  const added = saved.find((item) => item.foodId === chickpeas.id)!;
  expect(added.meal).toBe('dinner');
  expect(added.schemaVersion).toBe(1);
  expect(added.nutrientSnapshot['1003']).toBe(
    (chickpeas.nutrients['1003']! * added.grams) / 100,
  );
  await expect(page.getByTestId('coach-empty-reason')).toContainText(
    'completed day',
  );
  await page.getByRole('link', { name: /Review selected diary day/ }).click();
  await page.getByRole('button', { name: 'Undo last diary change' }).click();
  expect((await databaseCounts(page)).diaryEntries).toBe(1);
  expect(external).toEqual([]);
});

test('documented cup swaps use gram equivalence, keep identity and Undo restores the source', async ({
  page,
}) => {
  const { alternative, entry, card } = await synthetic(page, {}, 200);
  await page.getByRole('button', { name: 'Diary swaps', exact: true }).click();
  await expect(card).toContainText('200 g');
  await card.getByRole('button', { name: 'Preview diary swap' }).click();
  await page.getByRole('button', { name: 'Keep diary unchanged' }).click();
  expect(await storedRecords(page, 'diaryEntries')).toEqual([entry]);
  await card.getByRole('button', { name: 'Preview diary swap' }).click();
  await confirm(page);
  await expect(page.getByRole('dialog')).toBeHidden();
  const saved = (await storedRecords<DiaryEntry>(page, 'diaryEntries'))[0]!;
  expect(saved).toMatchObject({
    id: entry.id,
    foodId: alternative.id,
    grams: 200,
    nutrientSnapshot: { '1003': 40, '1079': 12 },
    originalTimezone: entry.originalTimezone,
  });
  await page.getByRole('button', { name: 'Undo last diary change' }).click();
  const restored = (await storedRecords<DiaryEntry>(page, 'diaryEntries'))[0]!;
  expect(restored.foodSnapshot).toEqual(entry.foodSnapshot);
  expect(restored.id).toBe(entry.id);
  expect(restored.revision).not.toBe(entry.revision);
});

test('diet and allergy filters fail closed until explicit current-source evidence is saved', async ({
  page,
}) => {
  const { alternative, card } = await synthetic(page, { diet: 'vegan' });
  await expect(card).toHaveCount(0);
  let dialog = await review(page, alternative);
  await dialog.getByLabel('Reviewed dietary suitability').selectOption('vegan');
  await dialog
    .getByLabel('Reviewed evidence source / notes')
    .fill('Synthetic manufacturer statement — isolated browser test');
  await dialog.getByRole('button', { name: 'Save food evidence' }).click();
  await expect(card).toBeVisible();
  dialog = await filters(page);
  await dialog
    .getByRole('checkbox', { name: /Allergy-sensitive filtering/ })
    .check();
  await dialog.getByRole('button', { name: 'Save coach filters' }).click();
  await expect(dialog).toBeHidden();
  await expect(card).toHaveCount(0);
  dialog = await review(page, alternative);
  await dialog
    .getByRole('checkbox', { name: /I reviewed the declared allergen/ })
    .check();
  await dialog
    .getByRole('checkbox', { name: /I reviewed the complete ingredient/ })
    .check();
  await dialog
    .getByLabel('Reviewed ingredients (comma-separated)')
    .fill('oats, soy flour');
  await dialog.getByLabel('Declared allergens (comma-separated)').fill('soy');
  await dialog.getByRole('button', { name: 'Save food evidence' }).click();
  await expect(card).toBeVisible();
  dialog = await filters(page);
  await dialog.getByLabel('Excluded ingredients / allergens').fill('Soy');
  await dialog.getByRole('button', { name: 'Save coach filters' }).click();
  await expect(dialog).toBeHidden();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(card).toHaveCount(0);
  expect((await databaseCounts(page)).diaryEntries).toBe(1);
});

test('preferred foods, helpful feedback, dismissal/restore and food-detail alternatives are functional', async ({
  page,
}) => {
  const { alternative, card } = await synthetic(page);
  let dialog = await filters(page);
  await dialog.getByRole('checkbox', { name: /Preferred foods only/ }).check();
  await dialog.getByRole('button', { name: 'Save coach filters' }).click();
  await expect(dialog).toBeHidden();
  await expect(card).toHaveCount(0);
  await page.goto(`/search?food=${encodeURIComponent(alternative.id)}`);
  dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: alternative.name }),
  ).toBeVisible();
  await dialog
    .getByRole('button', { name: 'Favorite food', exact: true })
    .click();
  await expect(
    dialog.getByRole('button', { name: 'Favorited', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('link', { name: 'Compare food alternatives' }).click();
  await expect(
    page.getByRole('button', { name: 'Food comparison', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Additions', exact: true }).click();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Helpful', exact: true }).click();
  await expect(
    card.getByRole('button', { name: 'Marked helpful' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(
    card.getByRole('button', { name: 'Marked helpful' }),
  ).toBeVisible();
  await card.getByRole('button', { name: 'Dismiss for this day' }).click();
  await expect(card).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Restore dismissed suggestions' })
    .click();
  await expect(card).toBeVisible();
  expect((await databaseCounts(page)).diaryEntries).toBe(1);
});

test('stale context and quota failure cannot apply an unreviewed or partial diary change', async ({
  page,
  context,
}) => {
  const { card, entry } = await synthetic(page);
  await card.getByRole('button', { name: 'Preview diary addition' }).click();
  const other = await context.newPage();
  await other.goto('/settings');
  await other
    .getByRole('checkbox', { name: /Save my own daily targets/ })
    .uncheck();
  await other
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await expect(
    other.getByText('Your preferences are saved on this device.'),
  ).toBeVisible();
  await confirm(page);
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    'Nothing was changed',
  );
  expect(await storedRecords(page, 'diaryEntries')).toEqual([entry]);
  await page.getByRole('button', { name: 'Keep diary unchanged' }).click();
  await other
    .getByRole('checkbox', { name: /Save my own daily targets/ })
    .check();
  await other
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await expect(
    other.getByText('Your preferences are saved on this device.'),
  ).toBeVisible();
  await other.close();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Preview diary addition' }).click();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'foodUsage') {
        IDBObjectStore.prototype.put = original;
        throw new DOMException(
          'Synthetic quota error — tests only',
          'QuotaExceededError',
        );
      }
      return original.apply(this, args);
    };
  });
  await confirm(page);
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    'Nothing was changed',
  );
  expect(await storedRecords(page, 'diaryEntries')).toEqual([entry]);
  await confirm(page);
  await expect(page.getByRole('dialog')).toBeHidden();
  expect((await databaseCounts(page)).diaryEntries).toBe(2);
});

test('weekly recurring counts use completed days and historic goals; empty and partial days are neutral', async ({
  page,
}) => {
  await boot(page);
  const source = coachFood('weekly source'),
    alternative = coachFood('alternative', {
      '1003': 20,
      '1079': 6,
      '1093': 0,
    });
  const entries = ['2026-03-02', '2026-03-03', '2026-03-04'].map((date) =>
    coachEntry(source, date),
  );
  await seed(page, [source, alternative], entries);
  await expect(
    page
      .getByText(/3 below selected lower target.*denominator 3 completed days/)
      .first(),
  ).toBeVisible();
  await expect(page.getByTestId('coach-empty-reason')).toContainText(
    'completed day',
  );
  await page
    .getByLabel('Choose diary date', { exact: true })
    .fill('2026-03-04');
  await expect(
    page.getByRole('article', { name: alternative.name, exact: true }),
  ).toBeVisible();
  await page
    .getByRole('link', { name: 'Explore insights', exact: true })
    .click();
  await expect(page.getByTestId('insight-denominator')).toHaveText(
    '3 of 7 complete',
  );
});

test('food comparison is hypothetical, uses matching documented measures, and never silently logs or swaps', async ({
  page,
}) => {
  const { source, alternative, entry } = await synthetic(page);
  await page.goto(
    `/coach?compare=${encodeURIComponent(source.id)}&grams=50&anchor=${encodeURIComponent(source.portions[0]!.id)}`,
  );
  const card = page.getByRole('article', {
    name: alternative.name,
    exact: true,
  });
  await expect(card).toBeVisible();
  await expect(card).toContainText('Hypothetical comparison');
  await expect(card).toContainText('50 g');
  await expect(card.getByRole('button', { name: /Preview diary/ })).toHaveCount(
    0,
  );
  expect(await storedRecords(page, 'diaryEntries')).toEqual([entry]);
  await card
    .getByRole('link', { name: 'View food details', exact: true })
    .click();
  await page
    .getByRole('link', { name: 'Review diet & allergen evidence', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Review food evidence', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Cancel review' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('real USDA coach, filters and confirmation are accessible and responsive in both themes', async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await boot(page);
  await seed(page, [banana, chickpeas], [coachEntry(banana)]);
  const card = page.getByRole('article', { name: chickpeas.name, exact: true });
  await expect(card).toBeVisible();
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
    await page.screenshot({
      path: `docs/screenshots/coach-${theme}-${testInfo.project.name}.png`,
      fullPage: true,
      animations: 'disabled',
    });
  }
  const trigger = page.getByRole('button', {
    name: 'Coach filters',
    exact: true,
  });
  await trigger.click();
  let results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(results.violations).toEqual([]);
  await page.screenshot({
    path: `docs/screenshots/coach-filters-dark-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await card.getByRole('button', { name: 'Preview diary addition' }).click();
  results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(results.violations).toEqual([]);
  await page.screenshot({
    path: `docs/screenshots/coach-confirm-dark-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
  await page.keyboard.press('Escape');
  await expect(
    card.getByRole('button', { name: 'Preview diary addition' }),
  ).toBeFocused();
  const evidenceDialog = await review(page, chickpeas);
  results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(results.violations).toEqual([]);
  await page.screenshot({
    path: `docs/screenshots/coach-review-dark-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
  await evidenceDialog
    .getByRole('checkbox', { name: /I reviewed the declared allergen/ })
    .check();
  await evidenceDialog
    .getByRole('checkbox', { name: /I reviewed the complete ingredient/ })
    .check();
  results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(results.violations).toEqual([]);
  await page.keyboard.press('Escape');
  expect((await databaseCounts(page)).foodReviews).toBe(0);
  expect(errors).toEqual([]);
});

test('full installed USDA catalog ranks locally with recorded browser timing', async ({
  page,
}, testInfo) => {
  test.setTimeout(60000);
  await boot(page);
  await seed(page, [banana], [coachEntry(banana)]);
  await page.goto('/search');
  await page
    .getByRole('button', { name: 'Install pack', exact: true })
    .first()
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: '8,227 foods found' }),
  ).toBeVisible({ timeout: 25000 });
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Install pack', exact: true }).click();
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Catalog installed on this device' }),
  ).toBeVisible({ timeout: 25000 });
  const start = performance.now();
  await page.goto('/coach');
  await expect(page.getByRole('article').first()).toBeVisible({
    timeout: 20000,
  });
  const elapsed = performance.now() - start;
  expect((await databaseCounts(page)).foods).toBe(13658);
  if (testInfo.project.name === 'desktop') {
    const { writeFile } = await import('node:fs/promises');
    await writeFile(
      'docs/recommendation-performance-phase8.json',
      JSON.stringify(
        {
          catalogCount: 13658,
          navigationToRecommendationsMs: elapsed,
          browserVersion: page.context().browser()!.version(),
          viewport: page.viewportSize(),
          note: 'Local Chrome, concurrent test load; includes navigation, database validation, ranking and rendering. No physical-device claim.',
        },
        null,
        2,
      ) + '\n',
    );
  }
});
