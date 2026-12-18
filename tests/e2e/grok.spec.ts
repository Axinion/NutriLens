import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import rawFoods from '../../fixtures/usda/foods.json' with { type: 'json' };
import type { Food } from '../../src/data/models';
const grokBanana = rawFoods.find((food) => food.id === 'usda:173944') as Food;
const grokChickpeas = rawFoods.find(
  (food) => food.id === 'usda:173757',
) as Food;
import { coachEntry, coachProfile } from '../../fixtures/coach';
import { defaultPreferences, PREFERENCES_KEY } from '../../src/lib/preferences';
import { GROK, type GrokContext } from '../../src/domain/grok-contract';
import { storedRecords } from './database-helpers';

const date = '2026-03-08',
  token = 'a'.repeat(64);
const usage = { day: '2026-12-18', attempts: 0, reservedUsd: 0 };
async function boot(page: Page) {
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
      },
      date,
    },
  );
  await page.goto('/coach');
  await expect(page.getByTestId('coach-empty-reason')).toBeVisible();
  await page.evaluate(
    ({ foods, entry, profile, date }) =>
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
            tx.objectStore('foods').put({ ...food, packId: 'usda-starter' });
          tx.objectStore('diaryEntries').put(entry);
          tx.objectStore('goalProfiles').put(profile);
          tx.objectStore('dayStatuses').put({
            localDate: date,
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
    {
      foods: [grokBanana, grokChickpeas],
      entry: coachEntry(grokBanana),
      profile: coachProfile(),
      date,
    },
  );
  await page.reload();
  await expect(
    page.getByRole('article', { name: grokChickpeas.name, exact: true }),
  ).toBeVisible();
}
async function mockStatus(page: Page) {
  await page.route('**/api/grok/status', (route) =>
    route.fulfill({
      json: {
        available: true,
        reason: 'ready',
        token,
        model: GROK.model,
        usage,
      },
    }),
  );
}
async function open(page: Page) {
  await page
    .getByRole('button', { name: 'Review optional Grok request' })
    .click();
  return page.getByRole('dialog');
}
async function select(page: Page) {
  const dialog = await open(page);
  await dialog
    .getByRole('checkbox', { name: grokChickpeas.name, exact: true })
    .check();
  return dialog;
}
function response(context: GrokContext) {
  return {
    model: GROK.model,
    usage: { ...usage, attempts: 1, reservedUsd: GROK.reserveUsd },
    tokens: { input: 2000, output: 100 },
    focus: {
      explanations: context.candidates.map((item) => ({
        candidateRef: item.ref,
        focusFactIds: [item.facts[1]?.id ?? item.facts[0]!.id],
      })),
    },
  };
}
async function approve(page: Page) {
  const dialog = page.getByRole('dialog');
  await dialog
    .getByRole('checkbox', { name: /I reviewed this preview/ })
    .check();
  await dialog
    .getByRole('button', { name: 'Send this preview to Grok' })
    .click();
}
test('default coach stays offline with no adapter calls, and disabled setup is honest', async ({
  page,
}) => {
  const external: string[] = [],
    localApi: string[] = [];
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'localhost') {
      external.push(url.href);
      return route.abort();
    }
    if (url.pathname.startsWith('/api/grok')) localApi.push(url.pathname);
    return route.continue();
  });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'onLine', { get: () => false }),
  );
  await boot(page);
  expect(external).toEqual([]);
  expect(localApi).toEqual([]);
  const dialog = await select(page);
  await expect(dialog).toContainText('adapter is disabled');
  await expect(
    dialog.getByRole('button', { name: 'Send this preview to Grok' }),
  ).toBeDisabled();
  await dialog.getByRole('button', { name: 'Keep local explanations' }).click();
  await expect(
    page.getByRole('button', { name: 'Review optional Grok request' }),
  ).toBeFocused();
  expect(localApi).toEqual(['/api/grok/status']);
  expect(external).toEqual([]);
  await expect(
    page.getByRole('article', { name: grokChickpeas.name, exact: true }),
  ).toContainText('Deterministic');
  await page.route('**/api/grok/status', (route) =>
    route.fulfill({
      status: 404,
      body: '<html>No optional adapter</html>',
      contentType: 'text/html',
    }),
  );
  const missing = await open(page);
  await expect(missing.getByRole('status')).toContainText(
    'local adapter could not be reached',
  );
  await missing
    .getByRole('button', { name: 'Keep local explanations' })
    .click();
  await expect(
    page.getByRole('article', { name: grokChickpeas.name, exact: true }),
  ).toBeVisible();
  expect(external).toEqual([]);
});
test('approved request contains exactly the preview; no automatic diary edits or stored consent', async ({
  page,
}) => {
  const sent: { consent: boolean; token: string; context: GrokContext }[] = [];
  await mockStatus(page);
  await page.route('**/api/grok/explain', (route) => {
    const body = route.request().postDataJSON();
    sent.push(body);
    return route.fulfill({ json: response(body.context) });
  });
  await boot(page);
  const before = await storedRecords(page, 'diaryEntries');
  const dialog = await open(page);
  await expect(
    dialog.getByRole('checkbox', { name: grokChickpeas.name, exact: true }),
  ).not.toBeChecked();
  await expect(
    dialog.getByRole('button', { name: 'Send this preview to Grok' }),
  ).toBeDisabled();
  await dialog
    .getByRole('checkbox', { name: grokChickpeas.name, exact: true })
    .check();
  const consent = dialog.getByRole('checkbox', {
    name: /I reviewed this preview/,
  });
  await consent.check();
  await dialog
    .getByRole('checkbox', { name: /Also share selected nutrient targets/ })
    .check();
  await expect(consent).not.toBeChecked();
  await dialog
    .getByRole('checkbox', { name: /Also share selected nutrient targets/ })
    .uncheck();
  const preview = JSON.parse((await dialog.locator('pre').textContent())!);
  expect(sent).toEqual([]);
  await approve(page);
  await expect(
    dialog.getByRole('status', { name: 'Grok fact highlights' }),
  ).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0]!.consent).toBe(true);
  expect(sent[0]!.token).toBe(token);
  expect(JSON.parse(preview.input)).toEqual(sent[0]!.context);
  expect(sent[0]!.context.summary).toEqual([]);
  expect(sent[0]!.context.candidates).toHaveLength(1);
  expect(sent[0]!.context.candidates[0]!.sourceId).toBe(grokChickpeas.sourceId);
  for (const field of [
    'localDate',
    'originalTimezone',
    'allergens',
    'profile',
    'createdAt',
  ])
    expect(JSON.stringify(sent)).not.toContain(field);
  expect(await storedRecords(page, 'diaryEntries')).toEqual(before);
  await dialog.getByRole('button', { name: 'Return to local coach' }).click();
  await expect(
    page.getByRole('button', { name: 'Review optional Grok request' }),
  ).toBeFocused();
  const reopened = await open(page);
  await expect(
    reopened.getByRole('checkbox', { name: grokChickpeas.name, exact: true }),
  ).not.toBeChecked();
  await expect(
    reopened.getByRole('checkbox', { name: /I reviewed this preview/ }),
  ).not.toBeChecked();
  expect(
    await page.evaluate(() =>
      JSON.stringify({
        local: { ...localStorage },
        session: { ...sessionStorage },
      }),
    ),
  ).not.toContain(token);
});
test('provider and local limit failures keep deterministic explanations without retries', async ({
  page,
}) => {
  await mockStatus(page);
  let calls = 0,
    error = 'credentials-rejected';
  await page.route('**/api/grok/explain', (route) => {
    calls++;
    return route.fulfill({ status: 502, json: { error } });
  });
  await boot(page);
  const before = await storedRecords(page, 'diaryEntries');
  for (const code of [
    'credentials-rejected',
    'provider-rate-limit',
    'provider-quota',
    'daily-limit',
    'timeout',
    'provider-error',
    'invalid-output',
  ]) {
    error = code;
    const dialog = await select(page);
    await approve(page);
    await expect(dialog.getByRole('status')).toContainText(
      'No automatic retry was made',
    );
    await dialog
      .getByRole('button', { name: 'Keep local explanations' })
      .click();
  }
  expect(calls).toBe(7);
  expect(await storedRecords(page, 'diaryEntries')).toEqual(before);
  await expect(
    page.getByRole('article', { name: grokChickpeas.name, exact: true }),
  ).toBeVisible();
});
test('invalid output cannot render unsupported claims even from a malformed adapter response', async ({
  page,
}) => {
  await mockStatus(page);
  await page.route('**/api/grok/explain', (route) => {
    const body = response(route.request().postDataJSON().context);
    body.focus.explanations[0]!.focusFactIds = ['c3.f7'];
    return route.fulfill({
      json: { ...body, untrustedClaim: 'UNSUPPORTED MEDICAL CLAIM 999' },
    });
  });
  await boot(page);
  const dialog = await select(page);
  await approve(page);
  await expect(dialog.getByRole('status')).toContainText(
    'Deterministic explanations remain available',
  );
  await expect(dialog).not.toContainText('UNSUPPORTED MEDICAL CLAIM');
  await expect(
    dialog.getByRole('status', { name: 'Grok fact highlights' }),
  ).toHaveCount(0);
});
test('cancelled or stale previews discard late results and preserve records', async ({
  page,
}) => {
  await mockStatus(page);
  let captured: Route | null = null;
  await page.route('**/api/grok/explain', (route) => {
    captured = route;
  });
  await boot(page);
  const before = await storedRecords(page, 'diaryEntries');
  const dialog = await select(page);
  await approve(page);
  await expect.poll(() => captured !== null).toBe(true);
  await dialog
    .getByRole('button', { name: 'Cancel request and close' })
    .click();
  await expect(dialog).toBeHidden();
  const cancelled = captured! as Route;
  await cancelled
    .fulfill({ json: response(cancelled.request().postDataJSON().context) })
    .catch(() => {});
  captured = null;
  await select(page);
  await approve(page);
  await expect.poll(() => captured !== null).toBe(true);
  const editor = await page.context().newPage();
  await editor.addInitScript(
    (date) => sessionStorage.setItem('nutrilens.selected-date', date),
    date,
  );
  await editor.goto('/');
  await editor.getByRole('button', { name: 'Reopen day', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const stale = captured! as Route;
  await stale
    .fulfill({ json: response(stale.request().postDataJSON().context) })
    .catch(() => {});
  await expect(page.getByTestId('coach-empty-reason')).toContainText(
    'completed day',
  );
  expect(await storedRecords(page, 'diaryEntries')).toEqual(before);
  await expect(
    page.getByRole('status', { name: 'Grok fact highlights' }),
  ).toHaveCount(0);
  await editor.close();
});
test('request preview and constrained highlights are accessible in light and dark layouts', async ({
  page,
}, testInfo) => {
  await mockStatus(page);
  await page.route('**/api/grok/explain', (route) =>
    route.fulfill({ json: response(route.request().postDataJSON().context) }),
  );
  await boot(page);
  for (const theme of ['light', 'dark']) {
    await page.evaluate((theme) => {
      document.documentElement.dataset.theme = theme;
      document.documentElement.style.colorScheme = theme;
    }, theme);
    const dialog = await select(page);
    await expect(dialog).toContainText('$0.018 reserved per attempt');
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await dialog.evaluate((element) => {
      element.scrollTop = 0;
    });
    await page.screenshot({
      path: `docs/screenshots/grok-preview-${theme}-${testInfo.project.name}.png`,
      fullPage: false,
    });
    await approve(page);
    await expect(
      dialog.getByRole('status', { name: 'Grok fact highlights' }),
    ).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({
      path: `docs/screenshots/grok-result-${theme}-${testInfo.project.name}.png`,
      fullPage: false,
    });
    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('button', { name: 'Review optional Grok request' }),
    ).toBeFocused();
  }
});
test('live middleware rejects cross-origin, alternate host and GET without enabling inference', async ({
  page,
}) => {
  await boot(page);
  const request = page.request;
  for (const headers of [
    { Origin: 'https://untrusted.example', Host: 'localhost:5173' },
    { Origin: 'http://localhost:5173', Host: 'untrusted.example:5173' },
    { Origin: 'null', Host: 'localhost:5173' },
  ]) {
    const result = await request.post('/api/grok/status', {
      headers: { ...headers, 'X-NutriLens-Request': '1' },
      data: {},
    });
    expect(result.status()).toBe(403);
    if (headers.Host === 'localhost:5173')
      expect(await result.json()).toEqual({ error: 'local-origin-required' });
    else expect(await result.text()).toContain('Blocked request');
  }
  for (const path of [
    '/.env.grok.local',
    '/.local/grok-budget.json',
    '/server/grok-plugin.ts',
    '/%2eenv.grok.local',
  ]) {
    const privateFile = await request.get(path);
    expect(privateFile.status()).toBe(403);
    expect(await privateFile.text()).not.toContain('XAI_API_KEY=');
  }
  const result = await request.get('/api/grok/status', {
    headers: { Origin: 'http://localhost:5173', 'X-NutriLens-Request': '1' },
  });
  expect(result.status()).toBe(405);
});
