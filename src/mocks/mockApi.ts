import type { Page, Route } from '@playwright/test';
import type { ApiEnvelope } from '@src/api/models';

/** `"/api/v1/fields"` (any method) or `"POST /api/v1/fields"`; query string and trailing slash ignored. */
export type MockTarget = string;

export interface MockApi {
  json(target: MockTarget, body: unknown, status?: number): Promise<void>;
  error(target: MockTarget, status: number, message?: string): Promise<void>;
  /** For the few endpoints that answer without the envelope. */
  raw(target: MockTarget, body: unknown, status?: number): Promise<void>;
  /** `"<METHOD> <path>"`, each one aborted. */
  readonly unmockedCalls: string[];
  /** `"<METHOD> <path> <status>"`, in order. */
  readonly servedCalls: string[];
}

const withoutTrailingSlash = (path: string): string => (path.length > 1 ? path.replace(/\/+$/, '') : path);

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

// Routes on the whole context, so popups are covered. Playwright tries routes last-registered-first:
// the catch-all registered here only gets what no later mock answers, and aborts it.
export async function mockApi(page: Page): Promise<MockApi> {
  const context = page.context();
  const unmockedCalls: string[] = [];
  const servedCalls: string[] = [];

  await context.route(isApiPath, async (route: Route) => {
    const request = route.request();
    unmockedCalls.push(`${request.method()} ${new URL(request.url()).pathname}`);
    await route.abort('blockedbyclient');
  });

  // A payload factory, so each response gets the timestamp of when it was served.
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
