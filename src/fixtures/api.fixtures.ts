import { test as base, expect } from '@playwright/test';
import { AuthApi } from '@src/api/AuthApi';
import { expectData } from '@src/api/expectData';
import { FieldsApi } from '@src/api/FieldsApi';
import type { NewUser, User } from '@src/api/models';
import { buildUser } from '@src/data/factories/user.factory';
import { deleteRegisteredUser, deleteTrackedUsers, UserTracker } from './cleanup';

export type RegisteredUser = NewUser & { token: string; id: User['id'] };

export interface UserCleanup {
  /** Call right after `buildUser()`, and again with the latest token once known (saves a login). */
  track(user: Pick<NewUser, 'email' | 'password'>, token?: string): void;
}

export interface ApiFixtures {
  authApi: AuthApi;
  registeredUser: RegisteredUser;
  apiToken: string;
  fieldsApi: FieldsApi;
  anonymousFieldsApi: FieldsApi;
  cleanupUsers: UserCleanup;
}

export const apiTest = base.extend<ApiFixtures>({
  authApi: async ({ request }, use) => {
    await use(new AuthApi(request));
  },

  registeredUser: async ({ authApi, request }, use) => {
    const user = buildUser();
    const { status, body } = await authApi.register(user);
    expect(status, `register ${user.email}: ${JSON.stringify(body)}`).toBe(201);
    const { token, user: created } = expectData({ status, body }, `register ${user.email}`);

    await use({ ...user, token, id: created.id });

    await deleteRegisteredUser(new FieldsApi(request, token), authApi, { email: user.email, token });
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

  cleanupUsers: async ({ authApi }, use) => {
    const tracker = new UserTracker();
    await use({ track: (user, token) => tracker.track(user, token) });

    await deleteTrackedUsers(authApi, tracker.users);
  },
});
