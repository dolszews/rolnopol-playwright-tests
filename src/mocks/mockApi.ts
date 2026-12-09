import type { Page, Route } from '@playwright/test';
import type { ApiEnvelope } from '../api/models';

export interface MockApi {
  /** Answer `path` (any method, any query string) with `{ success: true, data: body }`. */
  json(path: string, body: unknown, status?: number): Promise<void>;
  /** Answer `path` with `{ success: false, error: message }` and the given status. */
  error(path: string, status: number, message?: string): Promise<void>;
  /** Answer `path` with `body` as-is, for the few endpoints that skip the envelope. */
  raw(path: string, body: unknown, status?: number): Promise<void>;
  /** `"<METHOD> <path>"` of every API call that reached no mock (each was aborted). */
  readonly unmockedCalls: string[];
}

function envelope<T>(fields: Omit<ApiEnvelope<T>, 'timestamp'>): ApiEnvelope<T> {
  return { ...fields, timestamp: new Date().toISOString() };
}

const isApiPath = (url: URL): boolean => url.pathname.startsWith('/api/');

/**
 * Mocks the Rolnopol API for the page's whole browser context, so popups and other pages opened
 * from it are covered too. A catch-all route is registered first;
 * Playwright tries routes last-registered-first, so mocks added later win and
 * anything left over is recorded in `unmockedCalls` and aborted, never sent
 * to a real backend.
 */
export async function mockApi(page: Page): Promise<MockApi> {
  const context = page.context();
  const unmockedCalls: string[] = [];

  await context.route(isApiPath, async (route: Route) => {
    const request = route.request();
    unmockedCalls.push(`${request.method()} ${new URL(request.url()).pathname}`);
    await route.abort('blockedbyclient');
  });

  const fulfill = async (path: string, status: number, payload: unknown): Promise<void> => {
    await context.route(
      (url) => url.pathname === path,
      (route) => route.fulfill({ status, json: payload }),
    );
  };

  return {
    unmockedCalls,
    json: (path, body, status = 200) => fulfill(path, status, envelope({ success: true, data: body })),
    raw: (path, body, status = 200) => fulfill(path, status, body),
    error: (path, status, message = 'Mocked error') =>
      fulfill(path, status, envelope({ success: false, error: message })),
  };
}
