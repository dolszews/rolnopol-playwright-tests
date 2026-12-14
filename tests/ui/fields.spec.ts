import { buildField } from '@src/data/factories/field.factory';
import { expect, recordTestData, test } from '@src/fixtures';

test.describe('Fields management', { tag: '@ui' }, () => {
  test('logged-in farmer adds a field in the UI and it is persisted', async ({
    loggedInFieldsPage,
    fieldsApi,
  }) => {
    const field = recordTestData('field', buildField());

    await test.step('add the field in the UI', async () => {
      await loggedInFieldsPage.goto();
      await loggedInFieldsPage.addField(field);
      await expect(loggedInFieldsPage.fieldRow(field.name)).toBeVisible();
    });

    await test.step('check it is stored in the backend', async () => {
      expect(await fieldsApi.findByName(field.name)).toMatchObject(field);
    });
  });
});
