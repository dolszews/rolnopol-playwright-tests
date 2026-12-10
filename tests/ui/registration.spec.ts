import { UI_ROUTES } from '@src/config/routes';
import { buildUser } from '@src/data/factories/user.factory';
import { expect, test } from '@src/fixtures';

test.describe('Registration journey', () => {
  test('new farmer registers in the UI, logs in and lands on their profile @ui', async ({
    registerPage,
    loginPage,
    profilePage,
    cleanupUsers,
  }) => {
    const user = buildUser();
    cleanupUsers.track(user);

    await registerPage.goto();
    await registerPage.register(user);
    await expect(registerPage.successNotification).toBeVisible();

    // The app redirects to the login page on its own after a successful registration.
    await expect(loginPage.page).toHaveURL(new RegExp(UI_ROUTES.login));
    await loginPage.login(user.email, user.password);

    await expect(profilePage.page).toHaveURL(new RegExp(UI_ROUTES.profile));
    await expect(profilePage.displayedName).toContainText(user.displayedName);
    await expect(profilePage.email).toContainText(user.email);
  });
});
