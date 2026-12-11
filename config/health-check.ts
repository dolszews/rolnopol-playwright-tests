import { API_ROUTES, UI_ROUTES } from '../src/config/routes';

/**
 * Joins a base URL and an API route the same way the API clients do (`base + path`), so a path prefix
 * such as `https://host/rolnopol` is kept. `config/env.ts` strips trailing slashes too; this strips them
 * again for direct callers such as the unit tests.
 */
const join = (baseUrl: string, path: string): string => `${baseUrl.replace(/\/+$/, '')}${path}`;

/** `HTTP://Host:80/x` and `http://host/x` are the same address. */
const normalized = (url: string): string => new URL(url).href.replace(/\/+$/, '');

/**
 * Throws a readable error within `timeoutMs` when Rolnopol is down or unhealthy,
 * so a misconfigured run fails in seconds instead of after per-test timeouts.
 */
export async function assertAppReachable(baseUrl: string, timeoutMs = 5_000): Promise<void> {
  const hint = 'start it (see README) or run `npm run test:with-app`';
  let response: Response;
  try {
    response = await fetch(join(baseUrl, API_ROUTES.health), { signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Rolnopol not reachable at ${baseUrl} (${reason}) – ${hint}`, { cause: error });
  }
  if (!response.ok) {
    throw new Error(
      `Rolnopol not reachable at ${baseUrl} (health check returned HTTP ${response.status}) – ${hint}`,
    );
  }
}

/**
 * Probes the login page: a 2xx (after redirects) means the Rolnopol UI is served at this address.
 * The URL is resolved like `page.goto()` resolves it (`new URL(route, baseURL)`), so the probe checks
 * the page the UI tests will open.
 */
async function assertUiReachable(baseUrl: string, timeoutMs: number): Promise<void> {
  let status: number;
  try {
    status = (await fetch(new URL(UI_ROUTES.login, baseUrl), { signal: AbortSignal.timeout(timeoutMs) }))
      .status;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Rolnopol UI not reachable at ${baseUrl} (${reason}) – check BASE_URL`, { cause: error });
  }
  if (status < 200 || status >= 300) {
    throw new Error(
      `Rolnopol UI not reachable at ${baseUrl} (HTTP ${status} for the login page) – check BASE_URL`,
    );
  }
}

/**
 * Checks the API health endpoint and, only when the UI is served from a different address,
 * the UI as well. The common single-address setup therefore costs one request. Addresses are
 * compared after URL normalisation (scheme/host case, default port), not by DNS: `localhost` and
 * `127.0.0.1` still count as two.
 */
export async function assertEnvironmentReachable(
  { BASE_URL, API_BASE_URL }: { BASE_URL: string; API_BASE_URL: string },
  timeoutMs = 5_000,
): Promise<void> {
  await assertAppReachable(API_BASE_URL, timeoutMs);
  if (normalized(BASE_URL) !== normalized(API_BASE_URL)) await assertUiReachable(BASE_URL, timeoutMs);
}
