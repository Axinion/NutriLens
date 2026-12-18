import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page, Locator } from '@playwright/test';
import { defaultPreferences, PREFERENCES_KEY } from '../../src/lib/preferences';
import rawFoods from '../../fixtures/usda/foods.json' with { type: 'json' };
import type { DiaryEntry } from '../../src/data/diary-models';
import type {
  RecipeHeader,
  RecipeRevision,
} from '../../src/data/recipe-models';
import { databaseCounts, storedRecords } from './database-helpers';

async function boot(page: Page, path = '/recipes') {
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
async function createLabel(page: Page) {
  await page.goto('/search');
  await page
    .getByRole('button', { name: 'Create custom food', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Food name', { exact: true })
    .fill('E2E recipe label — synthetic test input');
  await dialog.getByLabel('Protein', { exact: true }).fill('20');
  await dialog.getByLabel('Sodium', { exact: true }).fill('0');
  await dialog
    .getByRole('button', { name: 'Save custom food', exact: true })
    .click();
  await expect(
    page.getByRole('dialog').getByRole('heading', {
      name: 'E2E recipe label — synthetic test input',
      exact: true,
    }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await page.goto('/recipes');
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
  await page.goto('/recipes');
}
async function addIngredient(dialog: Locator, name: string, grams = '200') {
  await dialog
    .getByRole('button', { name: 'Add local ingredient', exact: true })
    .click();
  await dialog
    .getByRole('searchbox', { name: 'Find recipe ingredient' })
    .fill(name);
  await dialog
    .getByRole('list', { name: 'Foods to log' })
    .getByRole('button')
    .filter({ hasText: name })
    .first()
    .click();
  const weights = dialog.getByRole('spinbutton', {
    name: /Ingredient \d+ grams/,
  });
  await weights.last().fill(grams);
}
async function createRecipe(
  page: Page,
  name = 'E2E measured recipe',
  food = 'E2E recipe label — synthetic test input',
  grams = '200',
  yieldGrams = '400',
  servings = '4',
) {
  await page
    .getByRole('button', { name: 'Create recipe', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Recipe name', { exact: true }).fill(name);
  await dialog
    .getByLabel('Final cooked yield (g)', { exact: true })
    .fill(yieldGrams);
  if (servings)
    await dialog
      .getByLabel('Number of recipe servings (optional)', { exact: true })
      .fill(servings);
  await addIngredient(dialog, food, grams);
  await dialog
    .getByRole('button', { name: 'Save recipe', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('status').filter({ hasText: 'Recipe saved locally.' }),
  ).toBeVisible();
  return page.getByRole('article', { name, exact: true });
}
async function logRecipe(
  page: Page,
  card: Locator,
  quantity = '1',
  unit = 'servings',
  day = '2026-03-08',
  meal = 'breakfast',
) {
  await card
    .getByRole('button', { name: 'Log recipe portion', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Entry date', { exact: true }).fill(day);
  await dialog.getByLabel('Meal', { exact: true }).selectOption(meal);
  await dialog
    .getByLabel('Recipe portion unit', { exact: true })
    .selectOption(unit);
  await dialog
    .getByLabel(
      unit === 'grams' ? 'Recipe weight (g)' : 'Number of recipe servings',
      { exact: true },
    )
    .fill(quantity);
  await dialog
    .getByRole('button', { name: 'Confirm recipe log', exact: true })
    .click();
  await expect(dialog).toBeHidden();
}
async function dismiss(page: Page) {
  const button = page.getByRole('button', { name: 'Dismiss diary notice' });
  if (await button.count()) await button.click();
}
async function templates(page: Page) {
  await page.goto('/recipes');
  await page
    .getByRole('button', { name: 'Meal templates', exact: true })
    .click();
}
async function logTemplate(
  page: Page,
  card: Locator,
  day: string,
  factor = '1',
  meal = 'preserve',
  label = 'Log meal template',
) {
  await card.getByRole('button', { name: label, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Meal log date', { exact: true }).fill(day);
  await dialog.getByLabel('Meal log group', { exact: true }).selectOption(meal);
  await dialog
    .getByLabel('Meal portion multiplier', { exact: true })
    .fill(factor);
  await dialog
    .getByRole('button', { name: 'Confirm meal log', exact: true })
    .click();
  await expect(dialog).toBeHidden();
}

test('real USDA recipe creation, serving/gram logs and template capture work with external internet blocked', async ({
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
  const card = await createRecipe(
    page,
    'Measured banana portions',
    'Bananas, raw',
    '200',
    '200',
    '2',
  );
  await expect(card).toContainText('Protein 1.09 g');
  await logRecipe(page, card, '2', 'servings', '2026-03-08', 'lunch');
  await logRecipe(page, card, '50', 'grams', '2026-03-08', 'dinner');
  await page.goto('/diary');
  await expect(page.getByTestId('daily-protein')).toContainText('2.73');
  await page.reload();
  await expect(page.getByTestId('daily-protein')).toContainText('2.73');
  await dismiss(page);
  await page
    .getByRole('button', { name: 'Save lunch as template', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Meal template name', { exact: true })
    .fill('Offline lunch');
  await dialog
    .getByRole('button', { name: 'Save meal template', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  expect((await databaseCounts(page)).diaryEntries).toBe(2);
  await templates(page);
  await logTemplate(
    page,
    page.getByRole('article', { name: 'Offline lunch', exact: true }),
    '2026-03-09',
    '.5',
    'breakfast',
  );
  await page.goto('/diary');
  await expect(page.getByTestId('daily-protein')).toContainText('1.09');
  const records = await storedRecords<DiaryEntry>(page, 'diaryEntries');
  expect(records).toHaveLength(3);
  expect(records.every((entry) => entry.schemaVersion === 2)).toBe(true);
  expect(external).toEqual([]);
});

test('recipe edits create versions; duplication and deletion cannot rewrite logged source snapshots', async ({
  page,
}) => {
  await boot(page);
  await createLabel(page);
  const card = await createRecipe(page);
  await logRecipe(page, card);
  await dismiss(page);
  await card
    .getByRole('button', { name: 'Edit current recipe', exact: true })
    .click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Ingredient 1 grams', { exact: true }).fill('400');
  await dialog
    .getByRole('button', { name: 'Save recipe revision', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(card).toContainText('REVISION 2');
  expect(
    await storedRecords<RecipeRevision>(page, 'recipeRevisions'),
  ).toHaveLength(2);
  await card.getByRole('button', { name: 'View recipe', exact: true }).click();
  dialog = page.getByRole('dialog');
  await expect(
    dialog
      .getByLabel('Recipe version', { exact: true })
      .locator('option')
      .filter({ hasText: 'Revision 1' }),
  ).toHaveCount(1);
  const options = await dialog
    .getByLabel('Recipe version', { exact: true })
    .locator('option')
    .evaluateAll((items) =>
      items.map((item) => ({
        value: (item as HTMLOptionElement).value,
        text: item.textContent ?? '',
      })),
    );
  await dialog
    .getByLabel('Recipe version', { exact: true })
    .selectOption(
      options.find((item) => item.text.includes('Revision 1'))!.value,
    );
  await expect(
    dialog.getByRole('row').filter({
      has: page.getByRole('rowheader', { name: 'Protein', exact: true }),
    }),
  ).toContainText('10 g');
  await page.keyboard.press('Escape');
  await card
    .getByRole('button', { name: 'Duplicate recipe', exact: true })
    .click();
  await expect(
    page.getByRole('article', {
      name: 'E2E measured recipe (copy)',
      exact: true,
    }),
  ).toBeVisible();
  await card
    .getByRole('button', { name: 'Delete recipe', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Keep library item', exact: true })
    .click();
  await expect(card).toBeVisible();
  await card
    .getByRole('button', { name: 'Delete recipe', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Confirm library delete', exact: true })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Recipe deleted.' }),
  ).toBeVisible();
  await page.goto('/diary');
  await expect(page.getByTestId('daily-protein')).toContainText('10');
  await page
    .getByRole('region', { name: 'Breakfast', exact: true })
    .getByRole('button', { name: 'Edit entry', exact: true })
    .click();
  dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Recipe portion unit', { exact: true })
    .selectOption('grams');
  await dialog.getByLabel('Recipe weight (g)', { exact: true }).fill('150');
  await dialog
    .getByRole('button', { name: 'Save entry changes', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('daily-protein')).toContainText('15');
  const entry = (await storedRecords<DiaryEntry>(page, 'diaryEntries'))[0]!;
  expect(entry.schemaVersion).toBe(2);
  if (entry.schemaVersion === 2) expect(entry.recipeSnapshot.number).toBe(1);
});

test('unmatched ingredients preserve known subtotals, measured zero and incomplete coverage', async ({
  page,
}) => {
  await boot(page);
  await createLabel(page);
  await page
    .getByRole('button', { name: 'Create recipe', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Recipe name', { exact: true })
    .fill('Partially known recipe');
  await dialog
    .getByLabel('Final cooked yield (g)', { exact: true })
    .fill('400');
  await addIngredient(dialog, 'E2E recipe label', '100');
  await dialog
    .locator('summary')
    .filter({ hasText: 'Ingredient without nutrition data' })
    .click();
  await dialog
    .getByLabel('Unmatched ingredient name', { exact: true })
    .fill('Unmatched ingredient — synthetic test');
  await dialog
    .getByLabel('Unmatched ingredient grams', { exact: true })
    .fill('100');
  await dialog
    .getByRole('button', {
      name: 'Add ingredient with unknown nutrition',
      exact: true,
    })
    .click();
  await expect(
    dialog.getByRole('row').filter({
      has: page.getByRole('rowheader', { name: 'Protein', exact: true }),
    }),
  ).toContainText('known subtotal');
  await dialog
    .getByRole('button', { name: 'Save recipe', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  const card = page.getByRole('article', {
    name: 'Partially known recipe',
    exact: true,
  });
  await logRecipe(page, card, '100', 'grams');
  await page.goto('/diary');
  await expect(page.getByTestId('daily-protein')).toContainText('5');
  await expect(page.getByTestId('daily-protein')).toContainText(
    'Known subtotal',
  );
  await expect(page.getByTestId('daily-protein')).toContainText('50%');
  await dismiss(page);
  await page.locator('.daily-nutrients > summary').click();
  await expect(
    page.getByRole('row').filter({
      has: page.getByRole('rowheader', { name: 'Sodium', exact: true }),
    }),
  ).toContainText('0 mg (known subtotal)');
  await expect(
    page.getByRole('row').filter({
      has: page.getByRole('rowheader', { name: 'Calcium', exact: true }),
    }),
  ).toContainText('Unavailable');
  const entry = (await storedRecords<DiaryEntry>(page, 'diaryEntries'))[0]!;
  expect(entry.nutrientSnapshot['1003']).toBeNull();
  if (entry.schemaVersion === 2)
    expect(entry.knownSubtotalSnapshot['1003']).toBe(5);
});

test('mixed food/recipe templates scale, duplicate and retain recipe snapshots after library deletion', async ({
  page,
}) => {
  await boot(page);
  await createLabel(page);
  const recipe = await createRecipe(page);
  await templates(page);
  await page
    .getByRole('button', { name: 'Create meal template', exact: true })
    .click();
  let dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Meal template name', { exact: true })
    .fill('Mixed meal');
  await dialog
    .getByRole('button', { name: 'Add food to template', exact: true })
    .click();
  await dialog.getByRole('searchbox').fill('E2E recipe label');
  await dialog
    .getByRole('list', { name: 'Foods to log' })
    .getByRole('button')
    .filter({ hasText: 'E2E recipe label' })
    .click();
  await dialog
    .getByLabel('Saved recipe for template', { exact: true })
    .selectOption({ label: 'E2E measured recipe · revision 1' });
  await dialog
    .getByRole('button', { name: 'Add recipe to template', exact: true })
    .click();
  await dialog
    .getByLabel('Template item 2 meal', { exact: true })
    .selectOption('dinner');
  await dialog
    .getByRole('button', { name: 'Save meal template', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  expect((await databaseCounts(page)).diaryEntries).toBe(0);
  await page.getByRole('button', { name: 'Your recipes', exact: true }).click();
  await recipe
    .getByRole('button', { name: 'Delete recipe', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Confirm library delete', exact: true })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Recipe deleted.' }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Meal templates', exact: true })
    .click();
  const card = page.getByRole('article', { name: 'Mixed meal', exact: true });
  await logTemplate(page, card, '2026-03-08', '.5');
  await page.goto('/diary');
  await expect(page.getByTestId('daily-protein')).toContainText('15');
  expect((await databaseCounts(page)).diaryEntries).toBe(2);
  await dismiss(page);
  await templates(page);
  await card
    .getByRole('button', { name: 'Edit meal template', exact: true })
    .click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Template item 1 grams', { exact: true }).fill('200');
  await dialog
    .getByRole('button', { name: 'Save meal template', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await card
    .getByRole('button', { name: 'Duplicate meal template', exact: true })
    .click();
  await expect(
    page.getByRole('article', { name: 'Mixed meal (copy)', exact: true }),
  ).toBeVisible();
  await card
    .getByRole('button', { name: 'Delete meal template', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Confirm library delete', exact: true })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Meal template deleted.' }),
  ).toBeVisible();
  await page.goto('/diary');
  await expect(page.getByTestId('daily-protein')).toContainText('15');
});

test('recorded meal/day capture and recent meal re-log require explicit confirmation', async ({
  page,
}) => {
  await boot(page);
  await createLabel(page);
  const card = await createRecipe(page);
  await logRecipe(page, card, '1', 'servings', '2026-03-08', 'breakfast');
  await logRecipe(page, card, '1', 'servings', '2026-03-08', 'lunch');
  await page.goto('/diary');
  await expect(page.getByTestId('daily-protein')).toContainText('20');
  await dismiss(page);
  for (const [button, name] of [
    ['Save breakfast as template', 'Morning template'],
    ['Save day as template', 'Day template'],
  ] as const) {
    await page.getByRole('button', { name: button, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Meal template name', { exact: true }).fill(name);
    await dialog
      .getByRole('button', { name: 'Save meal template', exact: true })
      .click();
    await expect(dialog).toBeHidden();
    await dismiss(page);
  }
  expect((await databaseCounts(page)).mealTemplates).toBe(2);
  expect((await databaseCounts(page)).diaryEntries).toBe(2);
  await templates(page);
  const recent = page
    .locator('.recent-meals > ul > li')
    .filter({ has: page.getByRole('heading', { name: /Breakfast/ }) });
  await logTemplate(
    page,
    recent,
    '2026-03-09',
    '1',
    'snacks',
    'Log previous meal',
  );
  await page.getByRole('link', { name: 'Diary', exact: true }).click();
  await expect(page.getByTestId('daily-protein')).toContainText('10');
  await page
    .getByRole('button', { name: 'Undo last diary change', exact: true })
    .click();
  await expect(page.getByText('Unlogged day', { exact: true })).toBeVisible();
  expect((await databaseCounts(page)).diaryEntries).toBe(2);
});

test('invalid yield/weights are not saved and unsaved recipe/template changes can be discarded', async ({
  page,
}) => {
  await boot(page);
  await page
    .getByRole('button', { name: 'Create recipe', exact: true })
    .click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Recipe name', { exact: true }).fill('Unsaved test');
  await dialog
    .getByRole('button', { name: 'Save recipe', exact: true })
    .click();
  expect((await databaseCounts(page)).recipes).toBe(0);
  expect(
    await dialog
      .getByLabel('Final cooked yield (g)', { exact: true })
      .evaluate((input: HTMLInputElement) => input.validity.valid),
  ).toBe(false);
  await dialog
    .locator('summary')
    .filter({ hasText: 'Ingredient without nutrition data' })
    .click();
  await dialog
    .getByLabel('Unmatched ingredient name', { exact: true })
    .fill('Unknown test');
  await dialog
    .getByLabel('Unmatched ingredient grams', { exact: true })
    .fill('0');
  await dialog
    .getByRole('button', {
      name: 'Add ingredient with unknown nutrition',
      exact: true,
    })
    .click();
  await expect(dialog.getByRole('alert')).toContainText(
    'positive measured grams',
  );
  await dialog
    .getByLabel('Unmatched ingredient grams', { exact: true })
    .fill('50');
  await dialog
    .getByRole('button', {
      name: 'Add ingredient with unknown nutrition',
      exact: true,
    })
    .click();
  await dialog.getByLabel('Final cooked yield (g)', { exact: true }).fill('-1');
  await dialog
    .getByRole('button', { name: 'Save recipe', exact: true })
    .click();
  expect((await databaseCounts(page)).recipes).toBe(0);
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('heading', { name: 'Discard recipe changes?', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Keep editing recipe', exact: true })
    .click();
  await expect(page.getByLabel('Recipe name', { exact: true })).toBeFocused();
  await page
    .getByRole('button', { name: 'Cancel recipe edit', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Discard recipe changes', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect((await databaseCounts(page)).recipes).toBe(0);
  await page
    .getByRole('button', { name: 'Meal templates', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Create meal template', exact: true })
    .click();
  dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Meal template name', { exact: true })
    .fill('Empty test');
  await dialog
    .getByRole('button', { name: 'Save meal template', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toContainText('Add at least one');
  expect((await databaseCounts(page)).mealTemplates).toBe(0);
});

test('recipe quota failure rolls back and stale edits cannot overwrite a newer revision', async ({
  page,
  context,
}) => {
  await boot(page);
  await createLabel(page);
  await page
    .getByRole('button', { name: 'Create recipe', exact: true })
    .click();
  let dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Recipe name', { exact: true })
    .fill('Concurrent recipe');
  await dialog
    .getByLabel('Final cooked yield (g)', { exact: true })
    .fill('400');
  await addIngredient(dialog, 'E2E recipe label');
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    Object.assign(window, {
      restoreRecipeWrites: () => {
        IDBObjectStore.prototype.put = original;
      },
    });
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<typeof original>
    ) {
      if (this.name === 'recipes')
        throw new DOMException('Recipe quota test', 'QuotaExceededError');
      return original.apply(this, args);
    };
  });
  await dialog
    .getByRole('button', { name: 'Save recipe', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toContainText(/quota/i);
  expect((await databaseCounts(page)).recipeRevisions).toBe(0);
  await page.evaluate(() =>
    (
      window as unknown as { restoreRecipeWrites: () => void }
    ).restoreRecipeWrites(),
  );
  await dialog
    .getByRole('button', { name: 'Save recipe', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  const other = await context.newPage();
  await other.goto('http://localhost:5173/recipes');
  await other
    .getByRole('article', { name: 'Concurrent recipe', exact: true })
    .getByRole('button', { name: 'Edit current recipe', exact: true })
    .click();
  await page
    .getByRole('article', { name: 'Concurrent recipe', exact: true })
    .getByRole('button', { name: 'Edit current recipe', exact: true })
    .click();
  dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Final cooked yield (g)', { exact: true })
    .fill('200');
  await dialog
    .getByRole('button', { name: 'Save recipe revision', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  const stale = other.getByRole('dialog');
  await stale.getByLabel('Final cooked yield (g)', { exact: true }).fill('300');
  await stale
    .getByRole('button', { name: 'Save recipe revision', exact: true })
    .click();
  await expect(stale.getByRole('alert')).toContainText('another tab');
  const header = (await storedRecords<RecipeHeader>(page, 'recipes'))[0]!;
  const revisions = await storedRecords<RecipeRevision>(
    page,
    'recipeRevisions',
  );
  expect(revisions).toHaveLength(2);
  expect(
    revisions.find((item) => item.id === header.currentRevisionId)
      ?.finalYieldGrams,
  ).toBe(200);
  await other.close();
});

test('recipe and template screens/dialogs are accessible in light/dark at every required size', async ({
  page,
}, testInfo) => {
  await boot(page);
  await install(page);
  const card = await createRecipe(
    page,
    'Banana, measured servings',
    'Bananas, raw',
    '200',
    '200',
    '2',
  );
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
    path: `docs/screenshots/recipes-${testInfo.project.name}.png`,
    fullPage: true,
    animations: 'disabled',
  });
  const edit = card.getByRole('button', {
    name: 'Edit current recipe',
    exact: true,
  });
  await edit.click();
  await accessible();
  await page.screenshot({
    path: `docs/screenshots/recipe-editor-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
  await page.keyboard.press('Escape');
  await expect(edit).toBeFocused();
  await card.getByRole('button', { name: 'View recipe', exact: true }).click();
  await accessible();
  await page.screenshot({
    path: `docs/screenshots/recipe-detail-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
  await page.keyboard.press('Escape');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await accessible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: `docs/screenshots/recipes-dark-${testInfo.project.name}.png`,
    fullPage: true,
    animations: 'disabled',
  });
  await card
    .getByRole('button', { name: 'Edit current recipe', exact: true })
    .click();
  await accessible();
  await page.keyboard.press('Escape');
  await page
    .getByRole('button', { name: 'Meal templates', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Create meal template', exact: true })
    .click();
  await accessible();
  await page.screenshot({
    path: `docs/screenshots/template-editor-dark-${testInfo.project.name}.png`,
    animations: 'disabled',
  });
});

test('native v3 database upgrade preserves a real food diary and adds empty recipe/template stores', async ({
  page,
}) => {
  const food = rawFoods.find((item) => item.id === 'usda:173944')!;
  const now = '2026-12-17T12:00:00.000Z';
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
    grams: 100,
    portionSnapshot: null,
    nutrientSnapshot: food.nutrients,
    sourceVersion: food.release,
    createdAt: now,
    updatedAt: now,
  };
  await page.addInitScript(
    ({ entry, food, prefs, now }) => {
      if (sessionStorage.getItem('seed-v3')) return;
      sessionStorage.setItem('seed-v3', '1');
      const request = indexedDB.open('nutrilens-local', 30);
      request.onupgradeneeded = () => {
        const db = request.result;
        function store(
          name: string,
          keyPath: string,
          indexes: {
            name: string;
            keyPath: string | string[];
            unique?: boolean;
          }[] = [],
        ) {
          const value = db.createObjectStore(name, { keyPath });
          for (const index of indexes)
            value.createIndex(index.name, index.keyPath, {
              unique: index.unique ?? false,
            });
          return value;
        }
        store('preferences', 'id').put({
          id: 'user',
          value: prefs,
          updatedAt: now,
        });
        store('foods', 'id', [
          { name: 'packId', keyPath: 'packId' },
          { name: 'provider', keyPath: 'provider' },
          {
            name: '[provider+sourceId]',
            keyPath: ['provider', 'sourceId'],
            unique: true,
          },
          { name: 'dataset', keyPath: 'dataset' },
          { name: 'category', keyPath: 'category' },
          { name: 'brand', keyPath: 'brand' },
        ]).put({ ...food, packId: 'usda-starter' });
        store('catalogs', 'id', [
          { name: 'version', keyPath: 'version' },
          { name: 'installedAt', keyPath: 'installedAt' },
        ]);
        store('foodUsage', 'foodId', [
          { name: 'lastViewedAt', keyPath: 'lastViewedAt' },
        ]);
        store('entrySnapshots', 'id', [
          { name: 'localDate', keyPath: 'localDate' },
          { name: '[localDate+meal]', keyPath: ['localDate', 'meal'] },
        ]);
        store('diaryEntries', 'id', [
          { name: 'localDate', keyPath: 'localDate' },
          { name: '[localDate+meal]', keyPath: ['localDate', 'meal'] },
          { name: 'foodId', keyPath: 'foodId' },
          { name: 'createdAt', keyPath: 'createdAt' },
        ]).put(entry);
        store('dayStatuses', 'localDate', [
          { name: 'status', keyPath: 'status' },
        ]).put({
          localDate: entry.localDate,
          status: 'partial',
          updatedAt: now,
        });
        store('goalProfiles', 'id', [
          { name: 'effectiveFrom', keyPath: 'effectiveFrom' },
          { name: 'sequence', keyPath: 'sequence', unique: true },
        ]);
      };
      request.onsuccess = () => request.result.close();
    },
    { entry, food, prefs: { ...defaultPreferences, onboarded: true }, now },
  );
  await page.goto('/diary');
  await page
    .getByLabel('Choose diary date', { exact: true })
    .fill('2026-03-08');
  await expect(page.getByTestId('daily-protein')).toContainText('1.09');
  expect(await storedRecords(page, 'diaryEntries')).toEqual([entry]);
  const counts = await databaseCounts(page);
  expect(counts.recipes).toBe(0);
  expect(counts.recipeRevisions).toBe(0);
  expect(counts.mealTemplates).toBe(0);
  expect(counts.foods).toBe(1);
  await page.goto('/recipes');
  await expect(
    page.getByRole('heading', {
      name: 'Your kitchen starts here.',
      exact: true,
    }),
  ).toBeVisible();
});
