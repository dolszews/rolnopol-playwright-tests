import { test as base, expect } from '@playwright/test';
import { AuthApi } from '../api/AuthApi';
import { FieldsApi } from '../api/FieldsApi';
import type { NewUser, User } from '../api/models';
import { seedUiSession } from '../auth/session';
import { buildUser } from '../data/factories/user.factory';
import { deleteTrackedUsers, UserTracker } from './cleanup';
import { mockFieldsPageDefaults } from '../mocks/fieldsPageDefaults';
import { type MockApi, mockApi } from '../mocks/mockApi';
import { FieldsPage } from '../pages/FieldsPage';
import { LoginPage } from '../pages/LoginPage';
import { ProfilePage } from '../pages/ProfilePage';
import { RegisterPage } from '../pages/RegisterPage';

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
  cleanupUsers: UserCleanup;
  registerPage: RegisterPage;
  loginPage: LoginPage;
  profilePage: ProfilePage;
  /** Fields page with the browser already logged in as `registeredUser`. */
  fieldsPage: FieldsPage;
  /**
   * Fields page with a fake session and every API call mocked. Calls the test leaves
   * unmocked are blocked and fail the test in teardown.
   */
  mockedFieldsPage: { page: FieldsPage; api: MockApi };
}

export const test = base.extend<Fixtures>({
  authApi: async ({ request }, use) => {
    await use(new AuthApi(request));
  },

  registeredUser: async ({ authApi }, use) => {
    const user = buildUser();
    const { status, body } = await authApi.register(user);
    expect(status, `register ${user.email}: ${JSON.stringify(body)}`).toBe(201);
    expect(body.data, `register ${user.email} returned no data: ${JSON.stringify(body)}`).toBeDefined();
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

  cleanupUsers: async ({ authApi }, use) => {
    const tracker = new UserTracker();
    await use({ track: (user, token) => tracker.track(user, token) });

    await deleteTrackedUsers(authApi, tracker.users);
  },

  registerPage: async ({ page }, use) => {
    await use(new RegisterPage(page));
  },

  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },

  profilePage: async ({ page }, use) => {
    await use(new ProfilePage(page));
  },

  fieldsPage: async ({ page, context, apiToken, baseURL }, use) => {
    await seedUiSession(context, apiToken, baseURL!);
    await use(new FieldsPage(page));
  },

  mockedFieldsPage: async ({ page, context, baseURL }, use) => {
    await seedUiSession(context, 'mock-token', baseURL!);
    const api = await mockApi(page);
    await mockFieldsPageDefaults(api);

    await use({ page: new FieldsPage(page), api });

    expect(api.unmockedCalls, 'unmocked API calls').toEqual([]);
  },
});

export { expect };
