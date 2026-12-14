import { expect, test } from '@src/fixtures';

test.describe('Login', { tag: '@ui' }, () => {
  test('a wrong password shows an error and keeps the farmer logged out', async ({
    loginPage,
    registeredUser,
  }) => {
    await loginPage.goto();

    await loginPage.login(registeredUser.email, `${registeredUser.password}-wrong`);

    await expect(loginPage.invalidCredentialsNotification).toBeVisible();
    await expect(loginPage.page).toHaveURL(loginPage.isCurrentUrl);
  });
});
