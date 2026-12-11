import { expect } from '@playwright/test';
import type { ApiResponse } from './BaseApiClient';

/**
 * Asserts that a response carries `data` and returns it typed, so callers need no `body.data!`.
 * Check the status first: this only proves the envelope has data.
 */
export function expectData<T>(res: ApiResponse<T>, label = 'response'): T {
  const { data } = res.body;
  // `toBeDefined()` alone lets `data: null` through, which would only fail later in the caller.
  expect(data ?? undefined, `${label} returned no data: ${JSON.stringify(res.body)}`).toBeDefined();
  return data as T;
}
