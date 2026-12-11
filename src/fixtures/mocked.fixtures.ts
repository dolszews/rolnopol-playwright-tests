import { test as base, expect } from '@playwright/test';
import { seedUiSession } from '@src/auth/session';
import { mockFieldsPageDefaults } from '@src/mocks/fieldsPageDefaults';
import { type MockApi, mockApi } from '@src/mocks/mockApi';
import { FieldsPage } from '@src/pages/FieldsPage';

export interface MockedFixtures {
  /** Every API call mocked; a call the test leaves unmocked fails it in teardown. */
  mockedFieldsPage: { page: FieldsPage; api: MockApi };
}

export const mockedTest = base.extend<MockedFixtures>({
  mockedFieldsPage: async ({ page, context, baseURL }, use) => {
    await seedUiSession(context, 'mock-token', baseURL!);
    const api = await mockApi(page);
    await mockFieldsPageDefaults(api);

    await use({ page: new FieldsPage(page), api });

    expect(api.unmockedCalls, 'unmocked API calls').toEqual([]);
  },
});
