import type { Locator, Page } from '@playwright/test';

export abstract class BasePage {
  protected abstract readonly path: string;

  constructor(readonly page: Page) {}

  readonly isCurrentUrl = (url: URL): boolean => url.pathname === this.path;

  notification(text: string | RegExp): Locator {
    return this.page.getByRole('alert').filter({ hasText: text });
  }

  async goto(): Promise<void> {
    await this.page.goto(this.path);
  }
}
