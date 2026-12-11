import { test as base, expect } from '@playwright/test';
import { AuthApi } from '@src/api/AuthApi';
import { expectData } from '@src/api/expectData';
import { FieldsApi } from '@src/api/FieldsApi';
import type { NewUser, User } from '@src/api/models';
import { buildUser } from '@src/data/factories/user.factory';
import { deleteRegisteredUser, deleteTrackedUsers, UserTracker } from './cleanup';

export type RegisteredUser = NewUser & { token: string; id: User['id'] };

/** Users created outside the API fixtures (e.g. through the UI), deleted after the test. */
export interface UserCleanup {
  /**
   * Call right after `buildUser()`. Call again with the user's token once the test has one:
   * cleanup then deletes with it and skips a rate-limited login. Pass the **latest** token: Rolnopol keeps
   * one token per user, so every login or registration invalidates the earlier ones.
   */
  track(user: Pick<NewUser, 'email' | 'password'>, token?: string): void;
}

export interface ApiFixtures {
  authApi: AuthApi;
  /** A fresh user registered through the API; after the test its fields, then the user, are deleted. */
  registeredUser: RegisteredUser;
  /** Token of `registeredUser`. */
  apiToken: string;
  /** Fields API authenticated as `registeredUser`. */
  fieldsApi: FieldsApi;
  /** Fields API without a token, for authorization checks. */
  anonymousFieldsApi: FieldsApi;
  cleanupUsers: UserCleanup;
}

/** API clients and test users. The UI fixtures build on these (a logged-in page needs a user). */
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

    // Fields first: Rolnopol's cascade on user delete sometimes leaves one behind (see deleteOwnFields).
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
