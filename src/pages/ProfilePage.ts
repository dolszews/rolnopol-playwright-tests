import type { Locator } from '@playwright/test';
import { UI_ROUTES } from '@src/config/routes';
import { BasePage } from './BasePage';

export class ProfilePage extends BasePage {
  protected readonly path = UI_ROUTES.profile;

  readonly displayedName: Locator = this.page.getByTestId('displayed-name');
  readonly email: Locator = this.page.getByTestId('email-value');
}
