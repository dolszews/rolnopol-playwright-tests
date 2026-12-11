import { API_ROUTES, UI_ROUTES } from '@src/config/routes';

// `base + path` like the API clients, so a path prefix such as https://host/rolnopol is kept.
// env.ts already strips trailing slashes, but direct callers (unit tests) may pass one.
const join = (baseUrl: string, path: string): string => `${baseUrl.replace(/\/+$/, '')}${path}`;

const canonicalUrl = (url: string): string => new URL(url).href.replace(/\/+$/, '');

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

// Resolved like page.goto() does, so it probes the page the UI tests will open.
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

// A full run uses about 60 of Rolnopol's 100 API requests per 30 s, so a run started right after another
// one gets 429s mid-run and leaks the users whose cleanup was refused. 65 is a full run plus a small margin,
// so a quick rerun of one spec still starts at once; raise it as the suite grows. NODE_ENV=test reports a
// limit far above it.
const REQUESTS_A_RUN_NEEDS = 65;
const WINDOW_SECONDS = 30;

type WaitOptions = { sleep?: (ms: number) => Promise<void>; log?: (message: string) => void };

export async function waitForFreshRateLimitWindow(
  apiBaseUrl: string,
  { sleep = (ms) => new Promise((done) => setTimeout(done, ms)), log = console.log }: WaitOptions = {},
): Promise<void> {
  let headers: Headers;
  try {
    ({ headers } = await fetch(join(apiBaseUrl, API_ROUTES.fields), { signal: AbortSignal.timeout(5_000) }));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Rate-limit probe of ${apiBaseUrl} failed (${reason})`, { cause: error });
  }
  const remainingHeader = headers.get('RateLimit-Remaining');
  if (remainingHeader === null) return;
  const remaining = Number(remainingHeader);
  if (!(remaining < REQUESTS_A_RUN_NEEDS)) return;

  const limit = headers.get('RateLimit-Limit') ?? '?';
  const resetSeconds = Number(headers.get('RateLimit-Reset') ?? WINDOW_SECONDS);
  const waitSeconds =
    Math.min(Number.isFinite(resetSeconds) ? resetSeconds : WINDOW_SECONDS, WINDOW_SECONDS) + 1;
  log(
    `Rolnopol rate limit: ${remaining} of ${limit} API requests left in this window, ` +
      `waiting ${waitSeconds} s for a fresh one`,
  );
  await sleep(waitSeconds * 1_000);
}

export async function assertEnvironmentReachable(
  { BASE_URL, API_BASE_URL }: { BASE_URL: string; API_BASE_URL: string },
  timeoutMs = 5_000,
): Promise<void> {
  await assertAppReachable(API_BASE_URL, timeoutMs);
  if (canonicalUrl(BASE_URL) !== canonicalUrl(API_BASE_URL)) await assertUiReachable(BASE_URL, timeoutMs);
}
