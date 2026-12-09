import { buildField } from '@src/data/factories/field.factory';
import { expect, test } from '@src/fixtures';

test.describe('Fields management', () => {
  test('logged-in farmer adds a field in the UI and it is persisted @ui', async ({
    fieldsPage,
    fieldsApi,
  }) => {
    const field = buildField();

    await fieldsPage.goto();
    await fieldsPage.addField(field);

    await expect(fieldsPage.fieldRow(field.name)).toBeVisible();
    expect(await fieldsApi.findByName(field.name)).toMatchObject(field);
  });
});
