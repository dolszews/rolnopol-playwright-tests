import { buildUser } from '@src/data/factories/user.factory';
import { expect, recordTestData, test } from '@src/fixtures';

test.describe('Registration journey', { tag: '@ui' }, () => {
  test('new farmer registers in the UI, logs in and lands on their profile', async ({
    registerPage,
    loginPage,
    profilePage,
    cleanupUsers,
  }) => {
    const user = recordTestData('user', buildUser());
    cleanupUsers.track(user);

    await test.step('register through the form', async () => {
      await registerPage.goto();
      await registerPage.register(user);
      await expect(registerPage.successNotification).toBeVisible();
    });

    await test.step('log in on the page the app redirects to', async () => {
      // The app redirects to the login page on its own after a successful registration.
      await expect(loginPage.page).toHaveURL(loginPage.isCurrentUrl);
      await loginPage.login(user.email, user.password);
    });

    await test.step('land on their own profile', async () => {
      await expect(profilePage.page).toHaveURL(profilePage.isCurrentUrl);
      await expect(profilePage.displayedName).toContainText(user.displayedName);
      await expect(profilePage.email).toContainText(user.email);
    });
  });
});
