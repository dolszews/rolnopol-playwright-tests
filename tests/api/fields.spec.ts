import { expectData } from '@src/api/expectData';
import { buildField } from '@src/data/factories/field.factory';
import { expect, test } from '@src/fixtures';

test.describe('Fields API', { tag: '@api' }, () => {
  test('farmer creates, updates and deletes a field via API', async ({ fieldsApi }) => {
    const field = buildField();

    const id = await test.step('create the field', async () => {
      const created = await fieldsApi.create(field);
      expect(created.status).toBe(201);
      const createdField = expectData(created, 'create field');
      expect(createdField).toMatchObject(field);
      expect(await fieldsApi.findByName(field.name)).toMatchObject({ id: createdField.id, ...field });
      return createdField.id;
    });

    await test.step('update its area', async () => {
      const updated = await fieldsApi.update(id, { area: field.area + 1 });
      expect(updated.status).toBe(200);
      expect(updated.body.data).toMatchObject({ id, area: field.area + 1 });
      expect((await fieldsApi.findByName(field.name))?.area).toBe(field.area + 1);
    });

    await test.step('delete it', async () => {
      const removed = await fieldsApi.remove(id);
      expect(removed.status).toBe(200);
      // DELETE answers 200 "field deleted" even when nothing matched, so only the list proves the
      // deletion. There is no GET /fields/:id, so absence is checked there.
      expect(await fieldsApi.findByName(field.name)).toBeUndefined();
    });
  });

  test('fields endpoint rejects unauthenticated requests', async ({ anonymousFieldsApi }) => {
    const res = await anonymousFieldsApi.list();

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });
});
