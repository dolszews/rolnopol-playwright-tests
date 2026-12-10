import { env } from './env';
import { assertEnvironmentReachable } from './health-check';

/** Runs once before all tests: refuses to start a run against an app that is not up. */
export default async function globalSetup(): Promise<void> {
  // NO_APP=1 (set by test:unit): the run needs no Rolnopol, so there is nothing to check.
  if (process.env.NO_APP === '1') return;
  await assertEnvironmentReachable(env);
}
