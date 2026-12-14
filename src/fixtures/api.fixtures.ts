import { type APIRequestContext, test as base, expect } from '@playwright/test';
import { AuthApi } from '@src/api/AuthApi';
import { expectData } from '@src/api/expectData';
import { FieldsApi } from '@src/api/FieldsApi';
import type { Field, NewUser, StaffMember, User } from '@src/api/models';
import { StaffApi } from '@src/api/StaffApi';
import { buildField } from '@src/data/factories/field.factory';
import { buildStaffMember } from '@src/data/factories/staff.factory';
import { buildUser } from '@src/data/factories/user.factory';
import { deleteRegisteredUser, deleteTrackedUsers, UserTracker } from './cleanup';
import { recordTestData } from './testData';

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
  /** A field of `registeredUser`, removed by that user's teardown. */
  existingField: Field;
  /** A staff member of `registeredUser`. */
  staffMember: StaffMember;
  /** A second farmer, for checks that accounts are separate. */
  otherUser: RegisteredUser;
  otherFieldsApi: FieldsApi;
}

async function withRegisteredUser(
  label: string,
  { authApi, request }: { authApi: AuthApi; request: APIRequestContext },
  use: (user: RegisteredUser) => Promise<void>,
): Promise<void> {
  const user = recordTestData(label, buildUser());
  const { status, body } = await authApi.register(user);
  // Without `data`, which holds the session token: the report shows this message as a step title.
  expect(status, `register ${user.email}: ${JSON.stringify({ ...body, data: undefined })}`).toBe(201);
  const { token, user: created } = expectData({ status, body }, `register ${user.email}`);

  await use({ ...user, token, id: created.id });

  await deleteRegisteredUser(new FieldsApi(request, token), authApi, { email: user.email, token });
}

export const apiTest = base.extend<ApiFixtures>({
  authApi: async ({ request }, use) => {
    await use(new AuthApi(request));
  },

  registeredUser: async ({ authApi, request }, use) => {
    await withRegisteredUser('registered user', { authApi, request }, use);
  },

  otherUser: async ({ authApi, request }, use) => {
    await withRegisteredUser('other user', { authApi, request }, use);
  },

  apiToken: async ({ registeredUser }, use) => {
    await use(registeredUser.token);
  },

  fieldsApi: async ({ request, apiToken }, use) => {
    await use(new FieldsApi(request, apiToken));
  },

  otherFieldsApi: async ({ request, otherUser }, use) => {
    await use(new FieldsApi(request, otherUser.token));
  },

  existingField: async ({ fieldsApi }, use) => {
    const created = await fieldsApi.create(recordTestData('existing field', buildField()));
    expect(created.status, `create field: ${JSON.stringify(created.body)}`).toBe(201);
    await use(expectData(created, 'create field'));
  },

  staffMember: async ({ request, apiToken }, use) => {
    const staffApi = new StaffApi(request, apiToken);
    const created = await staffApi.create(recordTestData('staff member', buildStaffMember()));
    expect(created.status, `create staff member: ${JSON.stringify(created.body)}`).toBe(201);
    const member = expectData(created, 'create staff member');

    await use(member);

    // DELETE answers 200 even when nothing matched, so the list is the proof.
    expect((await staffApi.remove(member.id)).status, `delete staff member ${member.id}`).toBe(200);
    const left = expectData(await staffApi.list(), 'list staff');
    expect(left.map(({ id }) => id)).not.toContain(member.id);
  },

  // Its own context: registering a user puts a session cookie into the shared one, which would log this client in.
  anonymousFieldsApi: async ({ playwright }, use) => {
    const cookieless = await playwright.request.newContext();
    await use(new FieldsApi(cookieless));
    await cookieless.dispose();
  },

  cleanupUsers: async ({ authApi }, use) => {
    const tracker = new UserTracker();
    await use({ track: (user, token) => tracker.track(user, token) });

    await deleteTrackedUsers(authApi, tracker.users);
  },
});
