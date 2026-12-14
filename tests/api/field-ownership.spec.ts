import { expectData } from '@src/api/expectData';
import { buildField } from '@src/data/factories/field.factory';
import { expect, recordTestData, test } from '@src/fixtures';

const DELETE_WIPES_FOREIGN_ASSIGNMENTS =
  "Rolnopol v1.128.0: DELETE /api/v1/fields/:id removes the staff assignments of another farmer's field; " +
  'cascadeDelete() in services/resource.service.js has no owner check';

const BODY_CAN_SET_OWNER =
  'Rolnopol v1.128.0: POST and PUT /api/v1/fields let the body overwrite userId, so a farmer can add or move a ' +
  'field to another account (services/resource.service.js create() and update())';

test.describe('Field ownership', { tag: '@api' }, () => {
  test("a farmer cannot see, update or delete another farmer's field", async ({
    existingField,
    fieldsApi,
    otherFieldsApi,
  }) => {
    await test.step('the other farmer does not see it', async () => {
      expect(await otherFieldsApi.findByName(existingField.name)).toBeUndefined();
    });

    await test.step('their update is refused and changes nothing', async () => {
      const updated = await otherFieldsApi.update(existingField.id, { area: existingField.area + 1 });
      expect(updated.status).toBe(404);
      expect(await fieldsApi.findByName(existingField.name)).toEqual(existingField);
    });

    await test.step('the field survives their delete', async () => {
      const removed = await otherFieldsApi.remove(existingField.id);
      // Rolnopol answers 200 although nothing matched; a refusal would be just as correct.
      expect([200, 403, 404]).toContain(removed.status);
      expect(await fieldsApi.findByName(existingField.name)).toEqual(existingField);
    });
  });

  // The tests below pin CURRENT (defective) behaviour. Their last assertion fails once Rolnopol is fixed.
  test(
    "deleting another farmer's field wipes its staff assignments (known defect)",
    { annotation: [{ type: 'issue', description: DELETE_WIPES_FOREIGN_ASSIGNMENTS }] },
    async ({ existingField, staffMember, fieldsApi, otherFieldsApi }) => {
      const assignedStaff = async (): Promise<number[]> =>
        expectData(await fieldsApi.listAssignments(), 'list assignments')
          .filter(({ fieldId }) => fieldId === existingField.id)
          .map(({ staffId }) => staffId);

      await test.step('the owner assigns a staff member to the field', async () => {
        const assigned = await fieldsApi.assignStaff(existingField.id, staffMember.id);
        expect(assigned.status).toBe(201);
        expect(await assignedStaff()).toEqual([staffMember.id]);
      });

      await test.step('the other farmer deletes the field: it stays, its assignment is gone', async () => {
        // Repeated, because Rolnopol can lose one wipe when parallel deletes overlap (JSONDatabase.update()
        // reads, awaits, then writes).
        await expect(async () => {
          expect((await otherFieldsApi.remove(existingField.id)).status).toBe(200);
          expect(await assignedStaff()).toEqual([]);
        }).toPass({ timeout: 5_000 });
        expect(await fieldsApi.findByName(existingField.name)).toEqual(existingField);
      });
    },
  );

  test(
    "a farmer can add a field to another farmer's account (known defect)",
    { annotation: [{ type: 'issue', description: BODY_CAN_SET_OWNER }] },
    async ({ registeredUser, fieldsApi, otherFieldsApi }) => {
      const field = recordTestData('field', buildField());
      const fieldForAnotherFarmer = { ...field, userId: registeredUser.id };

      // The status is not asserted: it depends on whether the sender owns any field (201) or none (500).
      await otherFieldsApi.create(fieldForAnotherFarmer);

      expect(await fieldsApi.findByName(field.name)).toMatchObject(field);
    },
  );

  test(
    "a farmer can move a field to another farmer's account (known defect)",
    { annotation: [{ type: 'issue', description: BODY_CAN_SET_OWNER }] },
    async ({ existingField, fieldsApi, otherUser, otherFieldsApi }) => {
      const changes = { area: existingField.area, userId: otherUser.id };

      // The status is not asserted: Rolnopol moves the field, then no longer finds it under the sender.
      await fieldsApi.update(existingField.id, changes);

      expect(await otherFieldsApi.findByName(existingField.name)).toEqual({ ...existingField, ...changes });
    },
  );
});
