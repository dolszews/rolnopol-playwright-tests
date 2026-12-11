import type { AuthApi } from '@src/api/AuthApi';
import type { FieldsApi } from '@src/api/FieldsApi';
import type { NewUser } from '@src/api/models';

export type UserDeleter = Pick<AuthApi, 'login' | 'deleteProfile'>;

export type TrackedUser = Pick<NewUser, 'email' | 'password'> & { token?: string };

// Only a login 401 (never registered) or 400 "Validation failed" (refused as invalid) means nothing to
// delete; anything else throws, so a leftover user never goes unnoticed.
export async function deleteTrackedUser(
  authApi: UserDeleter,
  { email, password, token }: TrackedUser,
): Promise<void> {
  // Safe with reused ids: Rolnopol keeps one token per user id, so a stale token can't delete a newer user.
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

// Rolnopol's cascade on user delete sometimes leaves a field behind under parallel load, so fields go
// first. The second list is the proof: DELETE answers 200 even when nothing matched.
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
    errors.push(error);
  }

  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, `Cleanup of ${email} failed in both steps`);
}
