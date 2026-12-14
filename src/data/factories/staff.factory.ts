import { faker } from '@faker-js/faker';
import type { NewStaffMember } from '@src/api/models';

/** A staff member with a unique `QA-Staff-*` surname, so assertions can target it among leftover data. */
export function buildStaffMember(overrides: Partial<NewStaffMember> = {}): NewStaffMember {
  return {
    name: faker.person.firstName(),
    surname: `QA-Staff-${faker.string.alphanumeric(8)}`,
    age: faker.number.int({ min: 18, max: 65 }),
    ...overrides,
  };
}
