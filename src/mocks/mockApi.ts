import type { Page, Route } from '@playwright/test';
import type { ApiEnvelope } from '@src/api/models';

/**
 * `"/api/v1/fields"` answers every method on that path; `"POST /api/v1/fields"` answers only POST
 * (other methods fall through to the next mock or the unmocked-call guard). Query strings and a
 * trailing slash are ignored.
 */
export type MockTarget = string;

export interface MockApi {
  /** Answer `target` with `{ success: true, data: body }`. */
  json(target: MockTarget, body: unknown, status?: number): Promise<void>;
  /** Answer `target` with `{ success: false, error: message }` and the given status. */
  error(target: MockTarget, status: number, message?: string): Promise<void>;
  /** Answer `target` with `body` as-is, for the few endpoints that skip the envelope. */
  raw(target: MockTarget, body: unknown, status?: number): Promise<void>;
  /** `"<METHOD> <path>"` of every API call that reached no mock (each was aborted). */
  readonly unmockedCalls: string[];
  /** `"<METHOD> <path> <status>"` of every API call a mock answered, in order. */
  readonly servedCalls: string[];
}

const withoutTrailingSlash = (path: string): string => (path.length > 1 ? path.replace(/\/+$/, '') : path);

/** Throws on a target that could never match, instead of letting it surface later as an unmocked call. */
function parseTarget(target: MockTarget): { method?: string; path: string } {
  const tokens = target.trim().split(/\s+/);
  const [method, rawPath] = tokens.length === 2 ? tokens : [undefined, tokens[0]];
  if (tokens.length > 2 || !rawPath?.startsWith('/')) {
    throw new Error(`Invalid mock target "${target}": expected "/path" or "METHOD /path"`);
  }
  const path = withoutTrailingSlash(rawPath.split('?')[0]!);
  return method === undefined ? { path } : { method: method.toUpperCase(), path };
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
  const servedCalls: string[] = [];

  await context.route(isApiPath, async (route: Route) => {
    const request = route.request();
    unmockedCalls.push(`${request.method()} ${new URL(request.url()).pathname}`);
    await route.abort('blockedbyclient');
  });

  /** `payload` is built per request, so envelope timestamps are the time each response was served. */
  const fulfill = async (target: MockTarget, status: number, payload: () => unknown): Promise<void> => {
    const { method, path } = parseTarget(target);
    await context.route(
      (url) => withoutTrailingSlash(url.pathname) === path,
      async (route) => {
        const request = route.request();
        if (method && request.method() !== method) return route.fallback();
        servedCalls.push(`${request.method()} ${new URL(request.url()).pathname} ${status}`);
        await route.fulfill({ status, json: payload() });
      },
    );
  };

  const envelope =
    <T>(fields: Omit<ApiEnvelope<T>, 'timestamp'>) =>
    (): ApiEnvelope<T> => ({
      ...fields,
      timestamp: new Date().toISOString(),
    });

  return {
    unmockedCalls,
    servedCalls,
    json: (target, body, status = 200) => fulfill(target, status, envelope({ success: true, data: body })),
    raw: (target, body, status = 200) => fulfill(target, status, () => body),
    error: (target, status, message = 'Mocked error') =>
      fulfill(target, status, envelope({ success: false, error: message })),
  };
}
