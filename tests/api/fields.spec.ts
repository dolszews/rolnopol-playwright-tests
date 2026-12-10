import { buildField } from '@src/data/factories/field.factory';
import { expect, test } from '@src/fixtures';

test.describe('Fields API', () => {
  test('farmer creates, updates and deletes a field via API @api', async ({ fieldsApi }) => {
    const field = buildField();

    const created = await fieldsApi.create(field);
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject(field);
    const id = created.body.data!.id;
    expect(await fieldsApi.findByName(field.name)).toMatchObject({ id, ...field });

    const updated = await fieldsApi.update(id, { area: field.area + 1 });
    expect(updated.status).toBe(200);
    expect((await fieldsApi.findByName(field.name))?.area).toBe(field.area + 1);

    const removed = await fieldsApi.remove(id);
    expect(removed.status).toBe(200);
    // There is no GET /fields/:id, so absence is checked on the list.
    expect(await fieldsApi.findByName(field.name)).toBeUndefined();
  });

  test('fields endpoint rejects unauthenticated requests @api', async ({ anonymousFieldsApi }) => {
    const res = await anonymousFieldsApi.list();

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });
});
