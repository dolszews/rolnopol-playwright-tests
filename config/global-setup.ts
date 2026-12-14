import { env } from './env';
import { assertEnvironmentReachable, warnWhenRateLimited } from './health-check';

export default async function globalSetup(): Promise<void> {
  // NO_APP=1 (set by test:unit): the run needs no Rolnopol, so there is nothing to check.
  if (process.env.NO_APP === '1') return;
  await assertEnvironmentReachable(env);
  await warnWhenRateLimited(env.API_BASE_URL, env.SYNTHETIC_TOKEN);
}
