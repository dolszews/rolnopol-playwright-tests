import { expect, test, type Page } from '@playwright/test';
import { mockApi } from '@src/mocks/mockApi';

const ORIGIN = 'http://mock.local';

/** Serves an empty document on a fake origin so in-page fetches are same-origin. */
async function openBlankApp(page: Page): Promise<void> {
  await page.route(`${ORIGIN}/`, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<html></html>' }),
  );
  await page.goto(`${ORIGIN}/`);
}

function fetchJson(page: Page, path: string, method = 'GET'): Promise<{ status: number; body: unknown }> {
  return page.evaluate(
    async ([url, verb]) => {
      const res = await fetch(url, { method: verb });
      return { status: res.status, body: (await res.json()) as unknown };
    },
    [`${ORIGIN}${path}`, method] as const,
  );
}

test.describe('mockApi', () => {
  test('serves enveloped JSON for a mocked path', async ({ page }) => {
    const api = await mockApi(page);
    await api.json('/api/v1/fields', [{ id: 1, name: 'A', area: 2 }]);
    await openBlankApp(page);

    const res = await fetchJson(page, '/api/v1/fields');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, data: [{ id: 1, name: 'A', area: 2 }] });
    expect(api.unmockedCalls).toEqual([]);
  });

  test('matches a mocked path regardless of query string', async ({ page }) => {
    const api = await mockApi(page);
    await api.json('/api/v1/fields', []);
    await openBlankApp(page);

    const res = await fetchJson(page, '/api/v1/fields?page=1');

    expect(res.body).toMatchObject({ success: true, data: [] });
    expect(api.unmockedCalls).toEqual([]);
  });

  test('serves an enveloped error with the given status', async ({ page }) => {
    const api = await mockApi(page);
    await api.error('/api/v1/fields', 500, 'Database unavailable');
    await openBlankApp(page);

    const res = await fetchJson(page, '/api/v1/fields');

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ success: false, error: 'Database unavailable' });
  });

  test('serves a raw (non-enveloped) body for endpoints that skip the envelope', async ({ page }) => {
    const api = await mockApi(page);
    await api.raw('/api/version', { version: 'mock' });
    await openBlankApp(page);

    const res = await fetchJson(page, '/api/version');

    expect(res.body).toEqual({ version: 'mock' });
    expect(api.unmockedCalls).toEqual([]);
  });

  test('a mock keyed "<METHOD> <path>" answers only that method; others reach the guard', async ({
    page,
  }) => {
    const api = await mockApi(page);
    await api.json('POST /api/v1/fields', { id: 7 }, 201);
    await openBlankApp(page);

    const created = await fetchJson(page, '/api/v1/fields', 'POST');
    await expect(fetchJson(page, '/api/v1/fields')).rejects.toThrow(/Failed to fetch/);

    expect(created).toMatchObject({ status: 201, body: { success: true, data: { id: 7 } } });
    expect(api.unmockedCalls).toEqual(['GET /api/v1/fields']);
  });

  test('matches a path with or without a trailing slash', async ({ page }) => {
    const api = await mockApi(page);
    await api.json('/api/v1/fields', []);
    await openBlankApp(page);

    const res = await fetchJson(page, '/api/v1/fields/');

    expect(res.body).toMatchObject({ success: true, data: [] });
    expect(api.unmockedCalls).toEqual([]);
  });

  test('stamps each response with the time it was served', async ({ page }) => {
    const api = await mockApi(page);
    await api.json('/api/v1/fields', []);
    await openBlankApp(page);
    // Taken after the page load, well after the mock was registered: a timestamp built at registration
    // would be earlier than this.
    const afterSetup = Date.now();

    const { body } = await fetchJson(page, '/api/v1/fields');

    expect(Date.parse((body as { timestamp: string }).timestamp)).toBeGreaterThanOrEqual(afterSetup);
  });

  test('ignores a query string in the mock target', async ({ page }) => {
    const api = await mockApi(page);
    await api.json('/api/v1/fields?page=1', []);
    await openBlankApp(page);

    const res = await fetchJson(page, '/api/v1/fields');

    expect(res.status).toBe(200);
    expect(api.unmockedCalls).toEqual([]);
  });

  for (const target of ['GET', 'api/v1/fields', 'GET /api/v1/fields extra', '']) {
    test(`rejects the malformed mock target "${target}" instead of never matching`, async ({ page }) => {
      const api = await mockApi(page);
      await expect(api.json(target, [])).rejects.toThrow(/Invalid mock target/);
    });
  }

  test('records every served call with its status', async ({ page }) => {
    const api = await mockApi(page);
    await api.error('/api/v1/fields', 500);
    await openBlankApp(page);

    await fetchJson(page, '/api/v1/fields?page=1');

    expect(api.servedCalls).toEqual(['GET /api/v1/fields 500']);
  });

  test('records and blocks an unmocked API call', async ({ page }) => {
    const api = await mockApi(page);
    await openBlankApp(page);

    await expect(fetchJson(page, '/api/v1/staff')).rejects.toThrow(/Failed to fetch/);
    expect(api.unmockedCalls).toEqual(['GET /api/v1/staff']);
  });

  test('also guards popups and other pages of the same browser context', async ({ page, context }) => {
    const api = await mockApi(page);
    await context.route(`${ORIGIN}/popup`, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<html></html>' }),
    );
    await openBlankApp(page);

    const [popup] = await Promise.all([
      page.waitForEvent('popup'),
      page.evaluate((url) => void window.open(url), `${ORIGIN}/popup`),
    ]);
    await popup.waitForLoadState();

    await expect(fetchJson(popup, '/api/v1/staff')).rejects.toThrow(/Failed to fetch/);
    expect(api.unmockedCalls).toEqual(['GET /api/v1/staff']);
  });
});
