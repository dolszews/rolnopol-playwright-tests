import { test as base, expect } from '@playwright/test';
import { seedUiSession } from '@src/auth/session';
import { mockFieldsPageDefaults } from '@src/mocks/fieldsPageDefaults';
import { type MockApi, mockApi } from '@src/mocks/mockApi';
import { FieldsPage } from '@src/pages/FieldsPage';

export interface MockedFixtures {
  /**
   * Fields page with a fake session and every API call mocked. Calls the test leaves
   * unmocked are blocked and fail the test in teardown.
   */
  mockedFieldsPage: { page: FieldsPage; api: MockApi };
}

/** Pages on a fully mocked API: no user, no real backend. */
export const mockedTest = base.extend<MockedFixtures>({
  mockedFieldsPage: async ({ page, context, baseURL }, use) => {
    await seedUiSession(context, 'mock-token', baseURL!);
    const api = await mockApi(page);
    await mockFieldsPageDefaults(api);

    await use({ page: new FieldsPage(page), api });

    expect(api.unmockedCalls, 'unmocked API calls').toEqual([]);
  },
});
