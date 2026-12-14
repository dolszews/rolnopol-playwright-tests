import type { NewUser } from '@src/api/models';
import { buildUser } from '@src/data/factories/user.factory';
import { expect, recordTestData, test } from '@src/fixtures';

const DISPLAYED_NAME_RULE =
  'Displayed name must be 3-20 characters long and contain only letters, numbers, spaces, hyphens, and underscores';

interface InvalidRegistration {
  /** Completes the title "registration with … is rejected". */
  input: string;
  /** Breaks one rule of an otherwise valid, unique user. */
  invalidate: (user: NewUser) => Partial<NewUser>;
  /** The app's validation message (after "Validation failed: "). */
  error: string;
}

// Rules from Rolnopol's helpers/validators.js (validateRegistrationData).
const invalidRegistrations: InvalidRegistration[] = [
  {
    input: 'an email without @',
    invalidate: (user) => ({ email: user.email.replace('@', '-at-') }),
    error: 'Email must be in a valid format',
  },
  {
    input: 'a 2-character password',
    invalidate: (user) => ({ password: user.password.slice(0, 2) }),
    error: 'Password must be at least 3 characters long',
  },
  {
    input: 'no password',
    invalidate: () => ({ password: undefined }),
    error: 'Password must be at least 3 characters long',
  },
  {
    input: 'a 2-character displayed name',
    invalidate: (user) => ({ displayedName: user.displayedName.slice(0, 2) }),
    error: DISPLAYED_NAME_RULE,
  },
  {
    input: 'HTML in the displayed name',
    invalidate: (user) => ({ displayedName: `${user.displayedName.slice(0, 10).trim()}<b>` }),
    error: DISPLAYED_NAME_RULE,
  },
];

test.describe('Authentication API', { tag: '@api' }, () => {
  test('new farmer can register and log in', async ({ authApi, cleanupUsers }) => {
    const user = recordTestData('user', buildUser());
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

  for (const { input, invalidate, error } of invalidRegistrations) {
    test(`registration with ${input} is rejected`, async ({ authApi, cleanupUsers }) => {
      const user = buildUser();
      const invalidUser = recordTestData('invalid user', { ...user, ...invalidate(user) });
      // Deleted again if the app wrongly accepts it.
      cleanupUsers.track(invalidUser);

      const res = await authApi.register(invalidUser);

      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ success: false, error: `Validation failed: ${error}` });
    });
  }

  test('registration with an email that is already taken is rejected', async ({
    authApi,
    registeredUser,
    cleanupUsers,
  }) => {
    const duplicate = recordTestData('duplicate user', buildUser({ email: registeredUser.email }));
    // Only deletes something if the app wrongly accepts it: the password differs from registeredUser's.
    cleanupUsers.track(duplicate);

    const res = await authApi.register(duplicate);

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ success: false, error: 'User with this email already exists' });
  });

  test('login with a wrong password is rejected', async ({ authApi, registeredUser }) => {
    const wrongPassword = `${registeredUser.password}-wrong`;

    const res = await authApi.login(registeredUser.email, wrongPassword);

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ success: false, error: 'Invalid credentials' });
  });
});
