import { API_ROUTES, SYNTHETIC_TOKEN_HEADER, UI_ROUTES } from '@src/config/routes';

// `base + path` like the API clients, so a path prefix such as https://host/rolnopol is kept.
// env.ts already strips trailing slashes, but direct callers (unit tests) may pass one.
const join = (baseUrl: string, path: string): string => `${baseUrl.replace(/\/+$/, '')}${path}`;

const canonicalUrl = (url: string): string => new URL(url).href.replace(/\/+$/, '');

export async function assertAppReachable(baseUrl: string, timeoutMs = 5_000): Promise<void> {
  const hint = 'run `npm run app:setup` once, then start it (see README) or run `npm run test:with-app`';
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

/** Rolnopol exempts only requests with its own SYNTHETIC_TOKEN from the API rate limit. */
export async function warnWhenRateLimited(
  apiBaseUrl: string,
  syntheticToken: string,
  warn: (message: string) => void = console.warn,
): Promise<void> {
  let verified: string | null;
  try {
    const { headers } = await fetch(join(apiBaseUrl, API_ROUTES.health), {
      headers: { [SYNTHETIC_TOKEN_HEADER]: syntheticToken },
      signal: AbortSignal.timeout(5_000),
    });
    verified = headers.get('X-Synthetic-Verified');
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    warn(`Could not check the rate limit of ${apiBaseUrl} (${reason})`);
    return;
  }
  if (verified === 'true') return;

  // Rolnopol answers "false" to a wrong token, and sends no such header while the feature flag is off.
  const fix =
    verified === null
      ? 'turn on its syntheticMonitoringEnabled feature flag'
      : "set the same SYNTHETIC_TOKEN in Rolnopol's .env (default value: see .env.example) and restart it";
  warn(
    `Rolnopol at ${apiBaseUrl} does not accept the SYNTHETIC_TOKEN of this run, so its limit of 100 API requests ` +
      'per 30 s applies: runs close together can fail with HTTP 429 and leave test users behind. ' +
      `To lift it, ${fix}.`,
  );
}

export async function assertEnvironmentReachable(
  { BASE_URL, API_BASE_URL }: { BASE_URL: string; API_BASE_URL: string },
  timeoutMs = 5_000,
): Promise<void> {
  await assertAppReachable(API_BASE_URL, timeoutMs);
  if (canonicalUrl(BASE_URL) !== canonicalUrl(API_BASE_URL)) await assertUiReachable(BASE_URL, timeoutMs);
}
