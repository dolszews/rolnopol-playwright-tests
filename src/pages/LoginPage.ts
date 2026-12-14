import type { Locator } from '@playwright/test';
import { UI_ROUTES } from '@src/config/routes';
import { BasePage } from './BasePage';

export class LoginPage extends BasePage {
  protected readonly path = UI_ROUTES.login;

  readonly emailInput: Locator = this.page.getByTestId('email-input');
  readonly passwordInput: Locator = this.page.getByTestId('password-input');
  readonly submitButton: Locator = this.page.getByTestId('login-submit-btn');
  readonly invalidCredentialsNotification: Locator = this.notification('Invalid credentials');

  async login(email: string, password: string): Promise<void> {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }
}
