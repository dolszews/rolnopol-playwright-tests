import type { BrowserContext } from '@playwright/test';

// Both cookies are needed: the UI checks the token and the `rolnopolIsLogged` flag client-side.
export async function seedUiSession(context: BrowserContext, token: string, baseURL: string): Promise<void> {
  await context.addCookies([
    { name: 'rolnopolToken', value: encodeURIComponent(token), url: baseURL },
    { name: 'rolnopolIsLogged', value: 'true', url: baseURL },
  ]);
}
