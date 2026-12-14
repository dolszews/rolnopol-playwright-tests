import { expect, mergeTests } from '@playwright/test';
import { mockedTest } from './mocked.fixtures';
import { uiTest } from './ui.fixtures';

export const test = mergeTests(uiTest, mockedTest);

export { expect };
export { recordTestData } from './testData';
export type { RegisteredUser, UserCleanup } from './api.fixtures';
