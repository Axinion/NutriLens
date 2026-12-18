import { storedPreferences } from './database-helpers';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { defaultPreferences, PREFERENCES_KEY } from '../../src/lib/preferences';

const settingsModule = (url: URL) =>
  /\/src\/features\/settings\.tsx$|\/assets\/settings-[^/]+\.js$/.test(
    url.pathname,
  );

async function openApp(page: Page, path = '/') {
  await page.addInitScript(
    ({ key, preferences }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(preferences));
    },
    {
      key: PREFERENCES_KEY,
      preferences: { ...defaultPreferences, onboarded: true },
    },
  );
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

async function openNavigation(page: Page, label: string) {
  const desktop = page.getByRole('navigation', {
    name: 'Primary navigation',
    exact: true,
  });
  if (await desktop.isVisible()) {
    await desktop.getByRole('link', { name: label, exact: true }).click();
  } else {
    const nav = page.getByRole('navigation', {
      name: 'Mobile navigation',
      exact: true,
    });
    if (['Today', 'Diary', 'Food Search'].includes(label)) {
      await nav
        .getByRole('link', {
          name: label === 'Food Search' ? 'Search' : label,
          exact: true,
        })
        .click();
    } else {
      await nav.getByRole('button', { name: 'More', exact: true }).click();
      await page
        .getByRole('navigation', { name: 'More navigation' })
        .getByRole('link', { name: label, exact: true })
        .click();
    }
  }
}

test('first launch can skip all optional setup', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Welcome',
  );
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Today.');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Today.');
  await expect(
    page.getByLabel('No recorded intake', { exact: true }),
  ).toHaveCount(4);
  await expect(
    page.getByRole('heading', { name: 'Calories', exact: true }),
  ).toHaveCount(0);
});

test('all seven routes are reachable through the appropriate navigation', async ({
  page,
}) => {
  await openApp(page);
  for (const label of [
    'Diary',
    'Food Search',
    'Insights',
    'Coach',
    'Recipes',
    'Settings',
    'Today',
  ]) {
    await openNavigation(page, label);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      label === 'Today' ? 'Today.' : label,
    );
    await expect(page.getByRole('main')).toBeFocused();
    await expect(page).toHaveTitle(new RegExp(label));
  }
});

test('date controls handle DST, direct selection, today, and shared diary date', async ({
  page,
}) => {
  await openApp(page);
  const input = page.getByLabel('Choose diary date', { exact: true });
  await input.fill('2026-03-08');
  await page.getByRole('button', { name: 'Next day', exact: true }).click();
  await expect(input).toHaveValue('2026-03-09');
  await page.getByRole('button', { name: 'Previous day', exact: true }).click();
  await expect(input).toHaveValue('2026-03-08');
  await openNavigation(page, 'Diary');
  await expect(
    page.getByLabel('Choose diary date', { exact: true }),
  ).toHaveValue('2026-03-08');
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  const today = await page.evaluate(() => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  });
  await expect(
    page.getByLabel('Choose diary date', { exact: true }),
  ).toHaveValue(today);
});

test('meal disclosure and add-food dialog work, contain focus, restore focus, and navigate', async ({
  page,
}) => {
  await openApp(page);
  await page.locator('summary').filter({ hasText: 'Breakfast' }).click();
  await expect(
    page.locator('details[open]').getByText('No foods recorded for this meal.'),
  ).toBeVisible();
  const add = page.getByRole('button', {
    name: 'Add food to breakfast',
    exact: true,
  });
  await add.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Add food to your day');
  for (let index = 0; index < 8; index++) {
    await page.keyboard.press('Tab');
    expect(
      await dialog.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(add).toBeFocused();
  await add.click();
  await dialog.getByRole('link', { name: 'Open food catalog' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Food Search',
  );
  await expect(page.getByRole('searchbox')).toHaveCount(1);
});

test('onboarding saves selected preferences and targets without an account', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByLabel('Preferred units').selectOption('imperial');
  await page.getByLabel('Dietary preference').selectOption('vegetarian');
  await page.getByLabel('Allergies or ingredients to exclude').fill('Peanuts');
  await page
    .getByRole('checkbox', { name: /Save my own daily targets/ })
    .check();
  await page.getByLabel('Protein (g)').fill('70');
  await page.getByRole('button', { name: 'Make yourself at home' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Today.');
  await expect(
    page
      .getByTestId('daily-protein')
      .getByText('Selected aim 70 g', { exact: true }),
  ).toBeVisible();
  await page.reload();
  await openNavigation(page, 'Settings');
  await expect(page.getByLabel('Preferred units')).toHaveValue('imperial');
  await expect(page.getByLabel('Dietary preference')).toHaveValue('vegetarian');
  await expect(
    page.getByLabel('Allergies or ingredients to exclude'),
  ).toHaveValue('Peanuts');
  await expect(page.getByLabel('Protein (g)')).toHaveValue('70');
});

test('themes, optional calories, disabled targets, and persistence work', async ({
  page,
}) => {
  await openApp(page, '/settings');
  await page.getByLabel('Appearance').selectOption('dark');
  await page.getByRole('checkbox', { name: /Show calories/ }).check();
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await openNavigation(page, 'Today');
  await expect(
    page.getByRole('heading', { name: 'Calories', exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await openNavigation(page, 'Settings');
  await page.getByLabel('Appearance').selectOption('light');
  await page.getByRole('checkbox', { name: /Show calories/ }).uncheck();
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await openNavigation(page, 'Today');
  await expect(
    page.getByRole('heading', { name: 'Calories', exact: true }),
  ).toHaveCount(0);
});

test('system theme follows device changes', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await openApp(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('invalid targets cannot be saved', async ({ page }) => {
  await openApp(page, '/settings');
  await page
    .getByRole('checkbox', { name: /Save my own daily targets/ })
    .check();
  await page.getByLabel('Protein (g)').fill('-1');
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  expect(
    await page
      .getByLabel('Protein (g)')
      .evaluate((element: HTMLInputElement) => element.validity.valid),
  ).toBe(false);
  expect((await storedPreferences(page))?.targets.protein).toBeNull();
});

test('reset requires confirmation and only clears app preferences', async ({
  page,
}) => {
  await openApp(page, '/settings');
  await page.evaluate(() => localStorage.setItem('unrelated', 'preserve'));
  await page
    .getByRole('button', { name: 'Reset preferences', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Keep preferences', exact: true })
    .click();
  expect(await storedPreferences(page)).not.toBeNull();
  await page
    .getByRole('button', { name: 'Reset preferences', exact: true })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Reset preferences', exact: true })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Preferences reset.' }),
  ).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('unrelated'))).toBe(
    'preserve',
  );
  expect(
    await page.evaluate((key) => localStorage.getItem(key), PREFERENCES_KEY),
  ).toBeNull();
});

test('blocked storage reports a session-only save and retry can recover', async ({
  page,
}) => {
  await openApp(page, '/settings');
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    Object.assign(window, {
      restoreStorage: () => {
        IDBObjectStore.prototype.put = original;
      },
    });
    IDBObjectStore.prototype.put = function (
      ...args: Parameters<typeof original>
    ) {
      if (this.name === 'preferences')
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      return original.apply(this, args);
    };
  });
  await page.getByLabel('Appearance').selectOption('dark');
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await expect(page.getByRole('alert')).toContainText('this tab only');
  await page.evaluate(() =>
    (window as unknown as { restoreStorage: () => void }).restoreStorage(),
  );
  await page.getByRole('button', { name: 'Retry saving', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('corrupt settings are preserved until explicit reset', async ({
  page,
}) => {
  await page.addInitScript(
    (key) => localStorage.setItem(key, '{broken'),
    PREFERENCES_KEY,
  );
  await page.goto('/settings');
  await expect(page.getByRole('alert')).toContainText(
    'Your stored copy has been preserved',
  );
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  expect(
    await page.evaluate((key) => localStorage.getItem(key), PREFERENCES_KEY),
  ).toBe('{broken');
});

test('external internet can be blocked while local navigation and settings work', async ({
  page,
}) => {
  const external: string[] = [];
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'localhost') await route.continue();
    else {
      external.push(url.href);
      await route.abort();
    }
  });
  await openApp(page);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(
    page.getByRole('status').filter({ hasText: 'Internet unavailable' }),
  ).toBeVisible();
  await openNavigation(page, 'Settings');
  await page.getByLabel('Preferred units').selectOption('imperial');
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await expect(
    page.getByText('Your preferences are saved on this device.'),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Preferred units')).toHaveValue('imperial');
  expect(external).toEqual([]);
  expect(
    await page.evaluate(() =>
      navigator.serviceWorker.getRegistrations().then((items) => items.length),
    ),
  ).toBe(0);
});

test('keyboard skip link and primary navigation work without pointer input', async ({
  page,
}) => {
  await openApp(page);
  // Start at document beginning; the first focusable item must be the skip link.
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Skip to content' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  const target = page.getByRole('navigation', {
    name: 'Primary navigation',
    exact: true,
  });
  if (await target.isVisible()) {
    await page.keyboard.press('Shift+Tab');
    // Traverse from the main region backwards until a navigation link is reached.
    for (let index = 0; index < 20; index++) {
      if (
        await target
          .getByRole('link', { name: 'Diary', exact: true })
          .evaluate((element) => element === document.activeElement)
      )
        break;
      await page.keyboard.press('Shift+Tab');
    }
    await expect(
      target.getByRole('link', { name: 'Diary', exact: true }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
  } else {
    // Mobile navigation occurs after the main region in document order.
    for (let index = 0; index < 40; index++) {
      const focused = await page
        .getByRole('navigation', { name: 'Mobile navigation' })
        .getByRole('link', { name: 'Diary', exact: true })
        .evaluate((element) => element === document.activeElement);
      if (focused) break;
      await page.keyboard.press('Tab');
    }
    await expect(
      page
        .getByRole('navigation', { name: 'Mobile navigation' })
        .getByRole('link', { name: 'Diary', exact: true }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
  }
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Diary');
});

test('all routes are accessible, fit the viewport, and produce no runtime errors', async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openApp(page);
  for (const path of [
    '/',
    '/diary',
    '/search',
    '/insights',
    '/coach',
    '/recipes',
    '/settings',
    '/welcome',
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    if (path === '/' || path === '/diary')
      await expect(page.getByTestId('daily-protein')).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      results.violations,
      `${path}: ${JSON.stringify(results.violations)}`,
    ).toEqual([]);
  }
  await page.goto('/');
  await expect(page.getByTestId('daily-protein')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    animations: 'disabled',
    path: `docs/screenshots/today-${testInfo.project.name}.png`,
    fullPage: true,
  });
  await page.goto('/settings');
  await page.getByLabel('Appearance').selectOption('dark');
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await page.goto('/');
  await expect(page.getByTestId('daily-protein')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    animations: 'disabled',
    path: `docs/screenshots/today-dark-${testInfo.project.name}.png`,
    fullPage: true,
  });
  const darkResults = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(darkResults.violations).toEqual([]);
  expect(errors).toEqual([]);
});

test('dialog accessibility and reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page);
  await page
    .getByRole('button', { name: 'Add food', exact: true })
    .first()
    .click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(results.violations).toEqual([]);
  expect(
    await page
      .locator('.dialog-content')
      .evaluate((element) => getComputedStyle(element).transitionDuration),
  ).toBe('1e-05s');
});

test('unknown routes have a working recovery link', async ({ page }) => {
  await openApp(page, '/does-not-exist');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'A little off the path.',
  );
  await page.getByRole('link', { name: 'Back to Today' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Today.');
});

test('real delayed route load announces loading then recovers', async ({
  page,
}) => {
  await openApp(page);
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(settingsModule, async (route) => {
    await gate;
    await route.continue();
  });
  await page.getByRole('link', { name: 'Open settings', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Opening your space…');
  release();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
});

test('failed route download has a working reload recovery', async ({
  page,
}) => {
  await openApp(page);
  const previous = await storedPreferences(page);
  await page.route(settingsModule, (route) => route.abort('failed'));
  await page.getByRole('link', { name: 'Open settings', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'This page couldn’t load.',
  );
  await page.unroute(settingsModule);
  await page
    .getByRole('button', { name: 'Reload NutriLens', exact: true })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
  expect(await storedPreferences(page)).toEqual(previous);
});
