import type { Locator, Page } from '@playwright/test';

/**
 * Base for all page objects: locators are readonly fields, methods describe user intent.
 * Paths are relative to `baseURL` and come from UI_ROUTES.
 */
export abstract class BasePage {
  protected abstract readonly path: string;

  constructor(readonly page: Page) {}

  /** Exact match on this page's path, for `expect(page).toHaveURL(po.isCurrentUrl)` (no regex wildcards). */
  readonly isCurrentUrl = (url: URL): boolean => url.pathname === this.path;

  /** Toast rendered by the app's shared notification component (role="alert"). */
  notification(text: string | RegExp): Locator {
    return this.page.getByRole('alert').filter({ hasText: text });
  }

  async goto(): Promise<void> {
    await this.page.goto(this.path);
  }
}
