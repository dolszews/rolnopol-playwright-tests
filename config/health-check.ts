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
