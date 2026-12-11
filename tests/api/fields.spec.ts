import { expectData } from '@src/api/expectData';
import type { NewField } from '@src/api/models';
import { buildField } from '@src/data/factories/field.factory';
import { expect, test } from '@src/fixtures';

const NO_FIELD_VALIDATION =
  'Rolnopol v1.128.0: POST /api/v1/fields stores the body as sent, without validation ' +
  '(services/resource.service.js:175 create(), controllers/resource.controller.js:70); invalid fields get 201';

interface InvalidField {
  /** Completes the title "field with … is accepted". */
  input: string;
  /** Breaks one rule of an otherwise valid, unique field. */
  invalidate: (field: NewField) => Partial<NewField>;
}

const invalidFields: InvalidField[] = [
  { input: 'a negative area', invalidate: (field) => ({ area: -field.area }) },
  { input: 'a zero area', invalidate: () => ({ area: 0 }) },
  { input: 'an empty name', invalidate: () => ({ name: '' }) },
  { input: 'a blank name', invalidate: () => ({ name: '   ' }) },
];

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

test.describe('Fields API input validation', { tag: '@api' }, () => {
  // Pins the CURRENT (defective) behaviour: the API accepts every invalid field. Expected once fixed: 400 with a
  // validation message. The status assertion then fails, the signal to flip these cases.
  for (const { input, invalidate } of invalidFields) {
    test(
      `field with ${input} is accepted (known defect)`,
      { annotation: [{ type: 'issue', description: NO_FIELD_VALIDATION }] },
      async ({ fieldsApi }) => {
        const field = buildField();
        const invalidField = { ...field, ...invalidate(field) };

        // Stored fields need no cleanup of their own: they are deleted with the owning registeredUser.
        const created = await fieldsApi.create(invalidField);

        expect(created.status).toBe(201);
        expect(expectData(created, 'create field')).toMatchObject(invalidField);
      },
    );
  }
});
