import { test } from '@playwright/test';

/**
 * Shows generated data as a `test data` annotation in the report, and returns it unchanged.
 * The annotation gives only the length of a password, and leaves out a token.
 */
export function recordTestData<T extends object>(label: string, data: T): T {
  const description = `${label}: ${JSON.stringify(data, hideSecrets)}`;
  test.info().annotations.push({ type: 'test data', description });
  return data;
}

function hideSecrets(key: string, value: unknown): unknown {
  if (key === 'token') return undefined;
  if (key === 'password' && typeof value === 'string') return `<${value.length} characters>`;
  return value;
}
