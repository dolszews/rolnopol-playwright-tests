import { faker } from '@faker-js/faker';
import type { NewUser } from '@src/api/models';

const DISPLAYED_NAME_MIN = 3;
const DISPLAYED_NAME_MAX = 20;

// Rolnopol's rule: 3–20 letters, digits, spaces, hyphens, underscores. A name left too short after
// cleaning (e.g. a non-ASCII first name) is padded with ASCII letters.
export function toDisplayedName(raw: string): string {
  const clean = (name: string): string =>
    name
      .replace(/[^a-zA-Z0-9 _-]/g, '')
      .slice(0, DISPLAYED_NAME_MAX)
      .trim();
  const name = clean(raw);
  return name.length >= DISPLAYED_NAME_MIN ? name : clean(`${name} ${faker.string.alpha(4)}`);
}

export function buildUser(overrides: Partial<NewUser> = {}): NewUser {
  return {
    email: `qa-${Date.now()}-${faker.string.alphanumeric(8).toLowerCase()}@test.local`,
    displayedName: toDisplayedName(`QA ${faker.person.firstName()}`),
    // Upper, lower, digit and symbol: the server needs only 3 characters, but its optional
    // registrationStrongPasswordEnabled rule needs 8 with all four kinds.
    password: `${faker.string.alpha({ length: 4, casing: 'upper' })}${faker.string.alpha({ length: 4, casing: 'lower' })}${faker.string.numeric(4)}!`,
    ...overrides,
  };
}
