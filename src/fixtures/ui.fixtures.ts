import { seedUiSession } from '@src/auth/session';
import { FieldsPage } from '@src/pages/FieldsPage';
import { LoginPage } from '@src/pages/LoginPage';
import { ProfilePage } from '@src/pages/ProfilePage';
import { RegisterPage } from '@src/pages/RegisterPage';
import { apiTest } from './api.fixtures';

export interface UiFixtures {
  registerPage: RegisterPage;
  loginPage: LoginPage;
  profilePage: ProfilePage;
  /** Fields page with the browser already logged in as `registeredUser`. */
  loggedInFieldsPage: FieldsPage;
}

/** Page objects against the real app. Extends the API fixtures: logged-in pages need a registered user. */
export const uiTest = apiTest.extend<UiFixtures>({
  registerPage: async ({ page }, use) => {
    await use(new RegisterPage(page));
  },

  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },

  profilePage: async ({ page }, use) => {
    await use(new ProfilePage(page));
  },

  loggedInFieldsPage: async ({ page, context, apiToken, baseURL }, use) => {
    await seedUiSession(context, apiToken, baseURL!);
    await use(new FieldsPage(page));
  },
});
