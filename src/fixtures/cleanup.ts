import type { AuthApi } from '@src/api/AuthApi';
import type { FieldsApi } from '@src/api/FieldsApi';
import type { NewUser } from '@src/api/models';

export type UserDeleter = Pick<AuthApi, 'login' | 'deleteProfile'>;

/** A user to delete after the test. `token`, when known, saves a login (auth calls are rate-limited). */
export type TrackedUser = Pick<NewUser, 'email' | 'password'> & { token?: string };

/**
 * Deletes a user known by credentials (e.g. created through the UI), using its token when one is known.
 * "Nothing to delete" is only a login 401 (never registered) or 400 "Validation failed" (the app refused
 * the user as invalid). Anything else unexpected (rate limit, 5xx, 2FA, no token) throws, so leftover users
 * never go unnoticed.
 */
export async function deleteTrackedUser(
  authApi: UserDeleter,
  { email, password, token }: TrackedUser,
): Promise<void> {
  // A stale or rejected token falls through to a fresh login, which decides what is left to delete.
  // A stale token cannot delete another user who got the same reused id: Rolnopol keeps one token per user
  // id, so registering that user replaced it.
  if (token && (await authApi.deleteProfile(token)).status === 200) return;

  const login = await authApi.login(email, password);
  if (login.status === 401) return;
  if (login.status === 400 && login.body.error?.startsWith('Validation failed')) return;
  // Rolnopol answers a 2FA challenge with 202, success false and data.twoFactorRequired.
  if (login.status === 202) {
    throw new Error(`Cleanup of ${email} failed: login needs two-factor auth ${JSON.stringify(login.body)}`);
  }
  if (login.status !== 200) {
    throw new Error(`Cleanup of ${email} failed: login HTTP ${login.status} ${JSON.stringify(login.body)}`);
  }
  const freshToken = login.body.data?.token;
  if (!freshToken) {
    throw new Error(`Cleanup of ${email} failed: login returned no token ${JSON.stringify(login.body)}`);
  }
  const removal = await authApi.deleteProfile(freshToken);
  if (removal.status !== 200) {
    throw new Error(
      `Cleanup of ${email} failed: delete HTTP ${removal.status} ${JSON.stringify(removal.body)}`,
    );
  }
}

/** Users to delete after a test, one entry per email. Tracking again with a token adds the token. */
export class UserTracker {
  private readonly byEmail = new Map<string, TrackedUser>();

  track({ email, password }: Pick<NewUser, 'email' | 'password'>, token?: string): void {
    const entry: TrackedUser = { email, password };
    const knownToken = token ?? this.byEmail.get(email)?.token;
    if (knownToken) entry.token = knownToken;
    this.byEmail.set(email, entry);
  }

  get users(): TrackedUser[] {
    return [...this.byEmail.values()];
  }
}

/** Deletes every tracked user, even after a failure, then reports all failures in one error. */
export async function deleteTrackedUsers(authApi: UserDeleter, users: TrackedUser[]): Promise<void> {
  const errors: unknown[] = [];
  for (const user of users) {
    try {
      await deleteTrackedUser(authApi, user);
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length > 0) {
    throw new AggregateError(
      errors,
      `Cleanup failed for ${errors.length} of ${users.length} tracked users: ` +
        errors.map((e) => (e instanceof Error ? e.message : String(e))).join(' | '),
    );
  }
}

export type FieldRemover = Pick<FieldsApi, 'list' | 'remove'>;

/**
 * Deletes every field the user owns, then checks that none is left (DELETE answers 200 even when nothing
 * matched). Run it before deleting the user: Rolnopol's cascade should remove the fields with the user, but
 * under parallel load about 1 field in 50 outlived its owner, and a reused user id hands it to the next user.
 * Safe because each test user is fresh: its list holds only what this test created (or such an orphan).
 */
export async function deleteOwnFields(fieldsApi: FieldRemover, owner: string): Promise<void> {
  const listed = await fieldsApi.list();
  const fields = listed.body.data;
  if (listed.status !== 200 || !Array.isArray(fields)) {
    throw new Error(
      `Field cleanup of ${owner} failed: list HTTP ${listed.status} ${JSON.stringify(listed.body)}`,
    );
  }
  if (fields.length === 0) return;

  for (const { id } of fields) {
    const removal = await fieldsApi.remove(id);
    if (removal.status !== 200) {
      throw new Error(
        `Field cleanup of ${owner} failed: delete of field ${id} HTTP ${removal.status} ${JSON.stringify(removal.body)}`,
      );
    }
  }

  const after = await fieldsApi.list();
  const left = after.body.data;
  if (after.status !== 200 || !Array.isArray(left)) {
    throw new Error(
      `Field cleanup of ${owner} failed: list HTTP ${after.status} ${JSON.stringify(after.body)}`,
    );
  }
  if (left.length > 0) {
    throw new Error(
      `Field cleanup of ${owner} failed: user still owns fields ${left.map((f) => f.id).join(', ')}`,
    );
  }
}

/**
 * Teardown of `registeredUser`: deletes the user's fields, then the user. The user delete is attempted even
 * when the field cleanup fails, so a failed cleanup never leaks the user as well; every failure is reported.
 */
export async function deleteRegisteredUser(
  fieldsApi: FieldRemover,
  authApi: Pick<AuthApi, 'deleteProfile'>,
  { email, token }: { email: string; token: string },
): Promise<void> {
  const errors: unknown[] = [];
  try {
    await deleteOwnFields(fieldsApi, email);
  } catch (error) {
    errors.push(error);
  }

  try {
    const removal = await authApi.deleteProfile(token);
    if (removal.status !== 200) {
      errors.push(
        new Error(
          `Cleanup of ${email} failed: delete HTTP ${removal.status} ${JSON.stringify(removal.body)}`,
        ),
      );
    }
  } catch (error) {
    // A network error must not hide the field error collected above.
    errors.push(error);
  }

  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, `Cleanup of ${email} failed in both steps`);
}
