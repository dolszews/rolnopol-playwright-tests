import type { Field } from '@src/api/models';
import { API_ROUTES } from '@src/config/routes';
import mockedFields from '@src/data/mocks/fields-list.json' with { type: 'json' };
import { buildField } from '@src/data/factories/field.factory';
import { expect, recordTestData, test } from '@src/fixtures';
import type { MockApi } from '@src/mocks/mockApi';
import type { FieldsPage } from '@src/pages/FieldsPage';

const fieldsList: Field[] = mockedFields;
const SAVE_ERROR = 'Storage unavailable';

const SAVE_ERROR_HIDDEN =
  'Rolnopol v1.128.0: public/staff-fields-main.html has two elements with id "fieldMessage" (lines 594 and 677); ' +
  'a save error goes to the first one, behind the open add-field modal, so the farmer sees no message';

interface FieldsApiState {
  state: string;
  /** Known app defect: the case asserts current behaviour and is annotated with the issue in the report. */
  knownBug?: string;
  arrange: (api: MockApi) => Promise<void>;
  assert: (page: FieldsPage, api: MockApi) => Promise<void>;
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
      // One row, not zero: the app renders the "No fields found." message as a list item.
      await expect(page.fieldRows).toHaveCount(1);
    },
  },
  {
    state: 'error',
    knownBug:
      'Rolnopol v1.128.0: StaffFieldsMainPage.init() re-renders the field list after a failed load ' +
      '(public/js/pages/staff-fields-main.js:43), replacing the error with "No fields found."',
    // Only the status matters: the app hides the server's message on 5xx.
    arrange: (api) => api.error(API_ROUTES.fields, 500),
    // Pins the CURRENT (buggy) behaviour, so every other check (page load, unmocked-call guard) stays strict.
    // Expected once fixed: loadError visible. This assertion then fails, the signal to flip it.
    assert: async (page, api) => {
      await expect(page.emptyState).toBeVisible();
      await expect(page.loadError).toBeHidden();
      // The visible state equals "empty", so prove the page really got the 500.
      expect(api.servedCalls).toContain(`GET ${API_ROUTES.fields} 500`);
    },
  },
];

test.describe('Fields page on a mocked API', { tag: '@mocked' }, () => {
  for (const { state, knownBug, arrange, assert } of states) {
    const annotation = knownBug ? [{ type: 'issue', description: knownBug }] : [];

    test(`renders the "${state}" state of the fields API`, { annotation }, async ({ mockedFieldsPage }) => {
      const { page, api } = mockedFieldsPage;
      await arrange(api);

      await page.goto();

      await assert(page, api);
    });
  }

  // Pins the CURRENT (buggy) place of the message. Once fixed, addFieldMessage should show it instead.
  test(
    'a failed save keeps the entered field, but its error stays behind the form (known defect)',
    { annotation: [{ type: 'issue', description: SAVE_ERROR_HIDDEN }] },
    async ({ mockedFieldsPage }) => {
      const { page, api } = mockedFieldsPage;
      const field = recordTestData('field', buildField());
      await api.json(`GET ${API_ROUTES.fields}`, []);
      await api.error(`POST ${API_ROUTES.fields}`, 500, SAVE_ERROR);
      await page.goto();

      await page.addField(field);

      await expect(page.messageBehindModal).toHaveText(SAVE_ERROR);
      await expect(page.addFieldMessage).toBeEmpty();
      await expect(page.notification(/./), 'no toast either').toHaveCount(0);
      await expect(page.nameInput).toHaveValue(field.name);
      await expect(page.areaInput).toHaveValue(String(field.area));
      await expect(page.emptyState).toBeVisible();
    },
  );
});
