import type { BrowserContext } from '@playwright/test';

/**
 * Logs the browser in without the login form by setting the cookies the Rolnopol UI reads.
 * Both are needed: the UI checks the token and the `rolnopolIsLogged` flag client-side.
 */
export async function seedUiSession(context: BrowserContext, token: string, baseURL: string): Promise<void> {
  await context.addCookies([
    { name: 'rolnopolToken', value: encodeURIComponent(token), url: baseURL },
    { name: 'rolnopolIsLogged', value: 'true', url: baseURL },
  ]);
}
