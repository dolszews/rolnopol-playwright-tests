import type { ApiResponse } from '@src/api/BaseApiClient';
import { expectData } from '@src/api/expectData';
import type { FieldsApi } from '@src/api/FieldsApi';
import type { Field, NewField } from '@src/api/models';
import { buildField } from '@src/data/factories/field.factory';
import { expect, recordTestData, test } from '@src/fixtures';

const NO_FIELD_VALIDATION =
  'Rolnopol v1.128.0: POST and PUT /api/v1/fields store the body as sent, without validation ' +
  '(services/resource.service.js create() and update()); invalid fields get 201 and 200';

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

interface ProtectedAction {
  /** Completes the title "… without a token is refused". */
  action: string;
  send: (api: FieldsApi, existing: Field) => Promise<ApiResponse<unknown>>;
}

const protectedActions: ProtectedAction[] = [
  { action: 'listing fields', send: (api) => api.list() },
  { action: 'creating a field', send: (api) => api.create(recordTestData('field', buildField())) },
  { action: 'updating a field', send: (api, { id, area }) => api.update(id, { area: area + 1 }) },
  { action: 'deleting a field', send: (api, { id }) => api.remove(id) },
];

test.describe('Fields API', { tag: '@api' }, () => {
  test('farmer creates, updates and deletes a field via API', async ({ fieldsApi }) => {
    const field = recordTestData('field', buildField());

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

  for (const { action, send } of protectedActions) {
    test(`${action} without a token is refused`, async ({ anonymousFieldsApi, existingField, fieldsApi }) => {
      const res = await send(anonymousFieldsApi, existingField);

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(await fieldsApi.findByName(existingField.name)).toEqual(existingField);
    });
  }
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
        const invalidField = recordTestData('invalid field', { ...field, ...invalidate(field) });

        const created = await fieldsApi.create(invalidField);

        expect(created.status).toBe(201);
        expect(expectData(created, 'create field')).toMatchObject(invalidField);
      },
    );
  }

  test(
    'update to a negative area is accepted (known defect)',
    { annotation: [{ type: 'issue', description: NO_FIELD_VALIDATION }] },
    async ({ existingField, fieldsApi }) => {
      const updated = await fieldsApi.update(existingField.id, { area: -existingField.area });

      expect(updated.status).toBe(200);
      expect((await fieldsApi.findByName(existingField.name))?.area).toBe(-existingField.area);
    },
  );
});
