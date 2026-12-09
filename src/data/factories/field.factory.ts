import { faker } from '@faker-js/faker';
import type { NewField } from '../../api/models';

/** A field with a unique `QA-Field-*` name, so assertions can target it among leftover data. */
export function buildField(overrides: Partial<NewField> = {}): NewField {
  return {
    name: `QA-Field-${faker.string.alphanumeric(8)}`,
    area: faker.number.int({ min: 1, max: 500 }),
    ...overrides,
  };
}
