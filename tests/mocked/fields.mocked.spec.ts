import type { Field } from '@src/api/models';
import { API_ROUTES } from '@src/config/routes';
import mockedFields from '@src/data/mocks/fields-list.json' with { type: 'json' };
import { expect, test } from '@src/fixtures';
import type { MockApi } from '@src/mocks/mockApi';
import type { FieldsPage } from '@src/pages/FieldsPage';

const fieldsList: Field[] = mockedFields;

interface FieldsApiState {
  state: string;
  /** Set when the app is known to violate the expectation; the test is then expected to fail. */
  knownBug?: string;
  arrange: (api: MockApi) => Promise<void>;
  assert: (page: FieldsPage) => Promise<void>;
}

const states: FieldsApiState[] = [
  {
    state: 'list',
    arrange: (api) => api.json(API_ROUTES.fields, fieldsList),
    assert: async (page) => {
      for (const field of fieldsList) await expect(page.fieldRow(field.name)).toBeVisible();
      // The data is fully controlled here, so an exact count is safe (unlike against the real DB).
      await expect(page.fieldRows).toHaveCount(fieldsList.length);
    },
  },
  {
    state: 'empty',
    arrange: (api) => api.json(API_ROUTES.fields, []),
    assert: async (page) => {
      await expect(page.emptyState).toBeVisible();
      await expect(page.fieldRows).toHaveCount(1);
    },
  },
  {
    state: 'error',
    knownBug:
      'Rolnopol v1.128.0: StaffFieldsMain.init() re-renders the field list after a failed load ' +
      '(public/js/pages/staff-fields-main.js:43), replacing the error with "No fields found."',
    arrange: (api) => api.error(API_ROUTES.fields, 500, 'Database unavailable'),
    assert: async (page) => {
      await expect(page.loadError).toBeVisible();
    },
  },
];

test.describe('Fields page on a mocked API', () => {
  for (const { state, knownBug, arrange, assert } of states) {
    test(`renders the "${state}" state of the fields API @mocked`, async ({ mockedFieldsPage }) => {
      test.fail(!!knownBug, knownBug);
      const { page, api } = mockedFieldsPage;
      await arrange(api);

      await page.goto();

      await assert(page);
    });
  }
});
