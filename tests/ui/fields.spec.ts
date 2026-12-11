import { buildField } from '@src/data/factories/field.factory';
import { expect, test } from '@src/fixtures';

test.describe('Fields management', { tag: '@ui' }, () => {
  test('logged-in farmer adds a field in the UI and it is persisted', async ({
    loggedInFieldsPage,
    fieldsApi,
  }) => {
    const field = buildField();

    await loggedInFieldsPage.goto();
    await loggedInFieldsPage.addField(field);

    await expect(loggedInFieldsPage.fieldRow(field.name)).toBeVisible();
    expect(await fieldsApi.findByName(field.name)).toMatchObject(field);
  });
});
