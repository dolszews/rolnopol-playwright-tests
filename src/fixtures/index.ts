import { test as base, expect } from '@playwright/test';
import { AuthApi } from '../api/AuthApi';
import { FieldsApi } from '../api/FieldsApi';
import type { NewUser, User } from '../api/models';
import { buildUser } from '../data/factories/user.factory';

export type RegisteredUser = NewUser & { token: string; id: User['id'] };

interface Fixtures {
  authApi: AuthApi;
  /** A fresh user registered through the API and deleted again after the test. */
  registeredUser: RegisteredUser;
  /** Token of `registeredUser`. */
  apiToken: string;
  /** Fields API authenticated as `registeredUser`. */
  fieldsApi: FieldsApi;
  /** Fields API without a token, for authorization checks. */
  anonymousFieldsApi: FieldsApi;
}

export const test = base.extend<Fixtures>({
  authApi: async ({ request }, use) => {
    await use(new AuthApi(request));
  },

  registeredUser: async ({ authApi }, use) => {
    const user = buildUser();
    const { status, body } = await authApi.register(user);
    expect(status, `register ${user.email}: ${JSON.stringify(body)}`).toBe(201);
    const { token, user: created } = body.data!;

    await use({ ...user, token, id: created.id });

    const cleanup = await authApi.deleteProfile(token);
    expect(cleanup.status, `cleanup of ${user.email}`).toBe(200);
  },

  apiToken: async ({ registeredUser }, use) => {
    await use(registeredUser.token);
  },

  fieldsApi: async ({ request, apiToken }, use) => {
    await use(new FieldsApi(request, apiToken));
  },

  anonymousFieldsApi: async ({ request }, use) => {
    await use(new FieldsApi(request));
  },
});

export { expect };
