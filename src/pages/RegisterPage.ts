import type { Locator } from '@playwright/test';
import type { NewUser } from '@src/api/models';
import { UI_ROUTES } from '@src/config/routes';
import { BasePage } from './BasePage';

export class RegisterPage extends BasePage {
  protected readonly path = UI_ROUTES.register;

  readonly emailInput: Locator = this.page.getByTestId('email-input');
  readonly displayedNameInput: Locator = this.page.getByTestId('display-name-input');
  readonly passwordInput: Locator = this.page.getByTestId('password-input');
  readonly submitButton: Locator = this.page.getByTestId('register-submit-btn');
  /** Inline form message (validation and server errors). */
  readonly message: Locator = this.page.getByTestId('register-message');
  /** Success is announced as a toast, after which the app redirects to the login page. */
  readonly successNotification: Locator = this.notification('Registration successful');

  async register(user: NewUser): Promise<void> {
    await this.emailInput.fill(user.email);
    await this.displayedNameInput.fill(user.displayedName);
    await this.passwordInput.fill(user.password);
    await this.submitButton.click();
  }
}
