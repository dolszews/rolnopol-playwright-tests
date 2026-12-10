import { buildUser } from '@src/data/factories/user.factory';
import { expect, test } from '@src/fixtures';

test.describe('Authentication API', () => {
  test('new farmer can register and log in @api', async ({ authApi }) => {
    const user = buildUser();

    const registration = await authApi.register(user);
    expect(registration.status).toBe(201);
    expect(registration.body.data?.user).toMatchObject({
      email: user.email,
      displayedName: user.displayedName,
    });
    expect(registration.body.data?.user).not.toHaveProperty('password');

    const login = await authApi.login(user.email, user.password);
    expect(login.status).toBe(200);
    expect(login.body.success).toBe(true);
    expect(login.body.data?.token).toEqual(expect.any(String));

    await authApi.deleteProfile(login.body.data!.token);
  });

  test('login with a wrong password is rejected @api', async ({ authApi, registeredUser }) => {
    const res = await authApi.login(registeredUser.email, 'Wrong-password-1');

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ success: false, error: 'Invalid credentials' });
  });
});
