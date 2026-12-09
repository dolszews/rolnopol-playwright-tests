import type { AuthApi } from '../api/AuthApi';
import type { NewUser } from '../api/models';

export type UserDeleter = Pick<AuthApi, 'login' | 'deleteProfile'>;

/**
 * Deletes a user known only by credentials (e.g. created through the UI).
 * Only a 401 is treated as "nothing to delete" (the test failed before the user existed);
 * anything else unexpected (rate limit, 5xx) throws, so leftover users never go unnoticed.
 */
export async function deleteTrackedUser(
  authApi: UserDeleter,
  { email, password }: Pick<NewUser, 'email' | 'password'>,
): Promise<void> {
  const login = await authApi.login(email, password);
  if (login.status === 401) return;
  if (login.status !== 200 || !login.body.data) {
    throw new Error(`Cleanup of ${email} failed: login HTTP ${login.status} ${JSON.stringify(login.body)}`);
  }
  const removal = await authApi.deleteProfile(login.body.data.token);
  if (removal.status !== 200) {
    throw new Error(
      `Cleanup of ${email} failed: delete HTTP ${removal.status} ${JSON.stringify(removal.body)}`,
    );
  }
}
