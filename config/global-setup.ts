import { env } from './env';
import { assertEnvironmentReachable } from './health-check';

/** Runs once before all tests: refuses to start a run against an app that is not up. */
export default async function globalSetup(): Promise<void> {
  if (process.env.SKIP_HEALTHCHECK === '1') return;
  await assertEnvironmentReachable(env);
}
