import { API_ROUTES } from '../src/config/routes';

/**
 * Throws a readable error within `timeoutMs` when Rolnopol is down or unhealthy,
 * so a misconfigured run fails in seconds instead of after per-test timeouts.
 */
export async function assertAppReachable(baseUrl: string, timeoutMs = 5_000): Promise<void> {
  const url = new URL(API_ROUTES.health, baseUrl).toString();
  const hint = 'start it (see README) or run with START_APP=true';
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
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

/** Any HTTP answer below 500 means the UI server is up (the root may redirect or 404). */
async function assertUiReachable(baseUrl: string, timeoutMs: number): Promise<void> {
  let status: number;
  try {
    status = (await fetch(new URL('/', baseUrl), { signal: AbortSignal.timeout(timeoutMs) })).status;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Rolnopol UI not reachable at ${baseUrl} (${reason}) – check BASE_URL`, { cause: error });
  }
  if (status >= 500)
    throw new Error(`Rolnopol UI not reachable at ${baseUrl} (HTTP ${status}) – check BASE_URL`);
}

/**
 * Checks the API health endpoint and, only when the UI is served from a different address,
 * the UI as well. The common single-address setup therefore costs one request.
 */
export async function assertEnvironmentReachable(
  { BASE_URL, API_BASE_URL }: { BASE_URL: string; API_BASE_URL: string },
  timeoutMs = 5_000,
): Promise<void> {
  await assertAppReachable(API_BASE_URL, timeoutMs);
  if (BASE_URL !== API_BASE_URL) await assertUiReachable(BASE_URL, timeoutMs);
}
