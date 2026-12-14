import { expect } from '@playwright/test';
import type { ApiResponse } from './BaseApiClient';

/** Check the status first: this only proves the envelope has data. */
export function expectData<T>(res: ApiResponse<T>, label = 'response'): T {
  const { data, ...envelope } = res.body;
  // Without `data`: the report shows this message as a step title on success too, and data can hold a token.
  // `toBeDefined()` alone lets `data: null` through, which would only fail later in the caller.
  expect(data ?? undefined, `${label} returned no data: ${JSON.stringify(envelope)}`).toBeDefined();
  return data as T;
}
