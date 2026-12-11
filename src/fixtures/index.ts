import { expect, mergeTests } from '@playwright/test';
import { mockedTest } from './mocked.fixtures';
import { uiTest } from './ui.fixtures';

/**
 * The `test` every spec imports. Fixtures live in one file per layer and are merged here:
 * - `api.fixtures.ts`: API clients, `registeredUser`, `cleanupUsers`
 * - `ui.fixtures.ts`: page objects against the real app (extends the API fixtures)
 * - `mocked.fixtures.ts`: pages on a fully mocked API
 */
export const test = mergeTests(uiTest, mockedTest);

export { expect };
export type { RegisteredUser, UserCleanup } from './api.fixtures';
