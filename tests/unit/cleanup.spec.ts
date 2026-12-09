import { expect, test } from '@playwright/test';
import type { ApiResponse } from '@src/api/BaseApiClient';
import type { AuthData } from '@src/api/models';
import { deleteTrackedUser, type UserDeleter } from '@src/fixtures/cleanup';

const user = { email: 'qa@test.local', password: 'Secret123!' };

function fakeAuthApi(loginStatus: number, deleteStatus = 200): UserDeleter & { deleted: string[] } {
  const deleted: string[] = [];
  return {
    deleted,
    login: () =>
      Promise.resolve({
        status: loginStatus,
        body: {
          success: loginStatus === 200,
          timestamp: '',
          data: loginStatus === 200 ? ({ token: 't-1' } as AuthData) : undefined,
        },
      } satisfies ApiResponse<AuthData>),
    deleteProfile: (token: string) => {
      deleted.push(token);
      return Promise.resolve({
        status: deleteStatus,
        body: { success: deleteStatus === 200, timestamp: '' },
      });
    },
  };
}

test.describe('deleteTrackedUser', () => {
  test('logs in and deletes the user', async () => {
    const api = fakeAuthApi(200);
    await deleteTrackedUser(api, user);
    expect(api.deleted).toEqual(['t-1']);
  });

  test('skips a user that does not exist (test failed before registering)', async () => {
    const api = fakeAuthApi(401);
    await deleteTrackedUser(api, user);
    expect(api.deleted).toEqual([]);
  });

  for (const status of [429, 500]) {
    test(`fails loudly when login answers ${status}, instead of leaking the user`, async () => {
      await expect(deleteTrackedUser(fakeAuthApi(status), user)).rejects.toThrow(
        new RegExp(`Cleanup of qa@test.local failed: login HTTP ${status}`),
      );
    });
  }

  test('fails loudly when the delete itself fails', async () => {
    await expect(deleteTrackedUser(fakeAuthApi(200, 500), user)).rejects.toThrow(/delete HTTP 500/);
  });
});
