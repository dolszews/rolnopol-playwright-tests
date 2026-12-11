import { expect, test } from '@playwright/test';
import type { ApiResponse } from '@src/api/BaseApiClient';
import type { ApiEnvelope, AuthData, Field } from '@src/api/models';
import {
  deleteOwnFields,
  deleteRegisteredUser,
  deleteTrackedUser,
  deleteTrackedUsers,
  type FieldRemover,
  type UserDeleter,
  UserTracker,
} from '@src/fixtures/cleanup';

const user = { email: 'qa@test.local', password: 'Secret123!' };

type FakeOptions = {
  /** Status of the cleanup login. */
  loginStatus?: number;
  /** Body of the cleanup login; defaults to a token for 200 and nothing otherwise. */
  loginBody?: Partial<ApiEnvelope<AuthData>>;
  /** Delete status per token; tokens not listed get 200. */
  deleteStatus?: Record<string, number>;
};

function fakeAuthApi({ loginStatus = 200, loginBody, deleteStatus = {} }: FakeOptions = {}): UserDeleter & {
  logins: string[];
  deleted: string[];
} {
  const logins: string[] = [];
  const deleted: string[] = [];
  return {
    logins,
    deleted,
    login: (email: string) => {
      logins.push(email);
      return Promise.resolve({
        status: loginStatus,
        body: {
          success: loginStatus === 200,
          timestamp: '',
          data: loginStatus === 200 ? ({ token: `t-${email}` } as AuthData) : undefined,
          ...loginBody,
        },
      } satisfies ApiResponse<AuthData>);
    },
    deleteProfile: (token: string) => {
      const status = deleteStatus[token] ?? 200;
      if (status === 200) deleted.push(token);
      return Promise.resolve({ status, body: { success: status === 200, timestamp: '' } });
    },
  };
}

test.describe('deleteTrackedUser', () => {
  test('logs in and deletes the user', async () => {
    const api = fakeAuthApi();
    await deleteTrackedUser(api, user);
    expect(api.deleted).toEqual(['t-qa@test.local']);
  });

  test('deletes with a known token without logging in again', async () => {
    const api = fakeAuthApi();
    await deleteTrackedUser(api, { ...user, token: 'known' });
    expect(api.logins).toEqual([]);
    expect(api.deleted).toEqual(['known']);
  });

  test('falls back to logging in when the known token is rejected', async () => {
    const api = fakeAuthApi({ deleteStatus: { stale: 403 } });
    await deleteTrackedUser(api, { ...user, token: 'stale' });
    expect(api.logins).toEqual(['qa@test.local']);
    expect(api.deleted).toEqual(['t-qa@test.local']);
  });

  test('skips a user that does not exist (test failed before registering)', async () => {
    const api = fakeAuthApi({ loginStatus: 401 });
    await deleteTrackedUser(api, user);
    expect(api.deleted).toEqual([]);
  });

  test('skips a user the app refused as invalid (login answers 400 "Validation failed")', async () => {
    const api = fakeAuthApi({
      loginStatus: 400,
      loginBody: { error: 'Validation failed: Invalid email format' },
    });
    await deleteTrackedUser(api, user);
    expect(api.deleted).toEqual([]);
  });

  test('fails loudly on a 400 that is not a validation failure', async () => {
    const api = fakeAuthApi({ loginStatus: 400, loginBody: { error: 'Bad request' } });
    await expect(deleteTrackedUser(api, user)).rejects.toThrow(/login HTTP 400/);
  });

  for (const status of [429, 500]) {
    test(`fails loudly when login answers ${status}, instead of leaking the user`, async () => {
      await expect(deleteTrackedUser(fakeAuthApi({ loginStatus: status }), user)).rejects.toThrow(
        new RegExp(`Cleanup of qa@test.local failed: login HTTP ${status}`),
      );
    });
  }

  test('names two-factor auth when login answers with a 2FA challenge', async () => {
    // Rolnopol's real challenge: 202, success false, data.twoFactorRequired and no token.
    const api = fakeAuthApi({
      loginStatus: 202,
      loginBody: { data: { twoFactorRequired: true, method: 'totp' } as unknown as AuthData },
    });
    await expect(deleteTrackedUser(api, user)).rejects.toThrow(/login needs two-factor auth/);
  });

  test('names the missing token when login answers 200 without one', async () => {
    const api = fakeAuthApi({ loginBody: { data: {} as AuthData } });
    await expect(deleteTrackedUser(api, user)).rejects.toThrow(/login returned no token/);
  });

  test('fails loudly when the delete itself fails', async () => {
    const api = fakeAuthApi({ deleteStatus: { 't-qa@test.local': 500 } });
    await expect(deleteTrackedUser(api, user)).rejects.toThrow(/delete HTTP 500/);
  });
});

test.describe('deleteTrackedUsers', () => {
  test('tries every user and reports all failures together', async () => {
    const api = fakeAuthApi({ deleteStatus: { 't-a@test.local': 500, 't-c@test.local': 500 } });
    const users = ['a', 'b', 'c'].map((name) => ({ email: `${name}@test.local`, password: 'Secret123!' }));

    const failure = await deleteTrackedUsers(api, users).catch((error: unknown) => error);

    expect(api.deleted).toEqual(['t-b@test.local']);
    expect(failure).toBeInstanceOf(AggregateError);
    expect((failure as AggregateError).message).toMatch(/2 of 3 tracked users/);
    expect((failure as AggregateError).errors.map(String)).toEqual([
      expect.stringContaining('a@test.local'),
      expect.stringContaining('c@test.local'),
    ]);
  });

  test('passes when every user is deleted', async () => {
    const api = fakeAuthApi();
    await deleteTrackedUsers(api, [user]);
    expect(api.deleted).toEqual(['t-qa@test.local']);
  });
});

test.describe('UserTracker', () => {
  test('tracking the same user again with a token adds the token, not a second user', () => {
    const tracker = new UserTracker();
    tracker.track(user);
    tracker.track(user, 'tok');
    expect(tracker.users).toEqual([{ ...user, token: 'tok' }]);
  });

  test('keeps a known token when the user is tracked again without one', () => {
    const tracker = new UserTracker();
    tracker.track(user, 'tok');
    tracker.track(user);
    expect(tracker.users).toEqual([{ ...user, token: 'tok' }]);
  });
});

type FakeFieldsOptions = {
  /** Status of every list call. */
  listStatus?: number;
  /** Delete status per field id; ids not listed get 200. */
  removeStatus?: Record<number, number>;
  /** Ids that DELETE answers 200 for but leaves in place, as Rolnopol does when nothing matched. */
  stuck?: number[];
  /** Replaces the listed data, e.g. `null` for a 200 without an array. */
  listData?: null;
};

function fakeFieldsApi(
  ids: number[],
  { listStatus = 200, removeStatus = {}, stuck = [], listData }: FakeFieldsOptions = {},
): FieldRemover & { removed: number[]; lists: number } {
  let stored = [...ids];
  const fake = {
    removed: [] as number[],
    lists: 0,
    list: () => {
      fake.lists += 1;
      const data = stored.map((id) => ({ id, name: `QA-Field-${id}`, area: 1 }));
      return Promise.resolve({
        status: listStatus,
        body: {
          success: listStatus === 200,
          timestamp: '',
          data: listStatus !== 200 || listData === null ? undefined : data,
        },
      } satisfies ApiResponse<Field[]>);
    },
    remove: (id: number) => {
      const status = removeStatus[id] ?? 200;
      if (status === 200) {
        fake.removed.push(id);
        if (!stuck.includes(id)) stored = stored.filter((storedId) => storedId !== id);
      }
      return Promise.resolve({ status, body: { success: status === 200, timestamp: '' } });
    },
  };
  return fake;
}

test.describe('deleteOwnFields', () => {
  test('deletes every listed field and checks the list again', async () => {
    const api = fakeFieldsApi([43, 44]);
    await deleteOwnFields(api, user.email);
    expect(api.removed).toEqual([43, 44]);
    expect(api.lists).toBe(2);
  });

  test('lists once and deletes nothing when the user owns no fields', async () => {
    const api = fakeFieldsApi([]);
    await deleteOwnFields(api, user.email);
    expect(api.removed).toEqual([]);
    expect(api.lists).toBe(1);
  });

  test('fails with the owner and status when the list cannot be read', async () => {
    const api = fakeFieldsApi([43], { listStatus: 429 });
    await expect(deleteOwnFields(api, user.email)).rejects.toThrow(/qa@test\.local.*HTTP 429/);
  });

  test('fails when the list answers 200 without an array', async () => {
    const api = fakeFieldsApi([43], { listData: null });
    await expect(deleteOwnFields(api, user.email)).rejects.toThrow(/qa@test\.local.*list HTTP 200/);
  });

  test('fails when a delete is refused', async () => {
    const api = fakeFieldsApi([43], { removeStatus: { 43: 500 } });
    await expect(deleteOwnFields(api, user.email)).rejects.toThrow(/field 43.*HTTP 500/);
  });

  test('fails when a field is still listed after its delete answered 200', async () => {
    const api = fakeFieldsApi([43, 44], { stuck: [44] });
    await expect(deleteOwnFields(api, user.email)).rejects.toThrow(/still owns fields 44/);
  });
});

test.describe('deleteRegisteredUser', () => {
  const registered = { email: user.email, token: 'reg-token' };

  test('deletes the fields first, then the user', async () => {
    const fields = fakeFieldsApi([43]);
    const auth = fakeAuthApi();
    const fieldsRemovedBeforeUser: number[] = [];
    const deleteProfile = auth.deleteProfile;
    auth.deleteProfile = (token) => {
      fieldsRemovedBeforeUser.push(...fields.removed);
      return deleteProfile(token);
    };

    await deleteRegisteredUser(fields, auth, registered);

    expect(fieldsRemovedBeforeUser).toEqual([43]);
    expect(auth.deleted).toEqual(['reg-token']);
  });

  test('still deletes the user when the field cleanup fails', async () => {
    const fields = fakeFieldsApi([43], { stuck: [43] });
    const auth = fakeAuthApi();

    await expect(deleteRegisteredUser(fields, auth, registered)).rejects.toThrow(/still owns fields 43/);
    expect(auth.deleted).toEqual(['reg-token']);
  });

  test('fails with the status when the user delete is refused', async () => {
    const auth = fakeAuthApi({ deleteStatus: { 'reg-token': 429 } });
    await expect(deleteRegisteredUser(fakeFieldsApi([]), auth, registered)).rejects.toThrow(
      /qa@test\.local.*delete HTTP 429/,
    );
  });

  test('reports both failures together when both steps fail', async () => {
    const fields = fakeFieldsApi([], { listStatus: 429 });
    const auth = fakeAuthApi({ deleteStatus: { 'reg-token': 500 } });

    const failure = await deleteRegisteredUser(fields, auth, registered).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(AggregateError);
    expect((failure as AggregateError).message).toMatch(/qa@test\.local/);
    expect((failure as AggregateError).errors.map(String)).toEqual([
      expect.stringContaining('list HTTP 429'),
      expect.stringContaining('delete HTTP 500'),
    ]);
  });

  test('keeps the field error when the user delete throws instead of answering', async () => {
    const fields = fakeFieldsApi([43], { stuck: [43] });
    const auth = fakeAuthApi();
    auth.deleteProfile = () => Promise.reject(new Error('socket hang up'));

    const failure = await deleteRegisteredUser(fields, auth, registered).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(AggregateError);
    expect((failure as AggregateError).errors.map(String)).toEqual([
      expect.stringContaining('still owns fields 43'),
      expect.stringContaining('socket hang up'),
    ]);
  });
});
