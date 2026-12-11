import { buildUser } from '@src/data/factories/user.factory';
import { expect, test } from '@src/fixtures';

test.describe('Authentication API', { tag: '@api' }, () => {
  test('new farmer can register and log in', async ({ authApi, cleanupUsers }) => {
    const user = buildUser();
    cleanupUsers.track(user);

    await test.step('register', async () => {
      const registration = await authApi.register(user);
      expect(registration.status).toBe(201);
      expect(registration.body.data?.user).toMatchObject({
        email: user.email,
        displayedName: user.displayedName,
      });
      expect(registration.body.data?.user).not.toHaveProperty('password');
    });

    await test.step('log in with the new account', async () => {
      const login = await authApi.login(user.email, user.password);
      // The login replaced the registration token: hand cleanup this one so it skips a rate-limited login.
      cleanupUsers.track(user, login.body.data?.token);
      expect(login.status).toBe(200);
      expect(login.body.success).toBe(true);
      expect(login.body.data?.token).toEqual(expect.any(String));
    });
  });

  test('login with a wrong password is rejected', async ({ authApi, registeredUser }) => {
    const wrongPassword = `${registeredUser.password}-wrong`;

    const res = await authApi.login(registeredUser.email, wrongPassword);

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ success: false, error: 'Invalid credentials' });
  });
});
