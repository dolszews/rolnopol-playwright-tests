import { faker } from '@faker-js/faker';
import type { NewUser } from '../../api/models';

const DISPLAYED_NAME_MIN = 3;
const DISPLAYED_NAME_MAX = 20;

/**
 * Rolnopol accepts 3–20 letters, digits, spaces, hyphens and underscores in displayedName. Other characters
 * are dropped; a name left too short (e.g. from a non-ASCII first name) gets random ASCII letters added.
 */
export function toDisplayedName(raw: string): string {
  const clean = (name: string): string =>
    name
      .replace(/[^a-zA-Z0-9 _-]/g, '')
      .slice(0, DISPLAYED_NAME_MAX)
      .trim();
  const name = clean(raw);
  return name.length >= DISPLAYED_NAME_MIN ? name : clean(`${name} ${faker.string.alpha(4)}`);
}

/**
 * A unique, valid user. The timestamp + random suffix keeps emails unique across
 * parallel workers and repeated runs against Rolnopol's persistent JSON database.
 */
export function buildUser(overrides: Partial<NewUser> = {}): NewUser {
  return {
    email: `qa-${Date.now()}-${faker.string.alphanumeric(8).toLowerCase()}@test.local`,
    displayedName: toDisplayedName(`QA ${faker.person.firstName()}`),
    // 13 chars with upper, lower, digit and symbol: passes the form, the server (min 8)
    // and the optional registrationStrongPasswordEnabled rule.
    password: `${faker.string.alpha({ length: 4, casing: 'upper' })}${faker.string.alpha({ length: 4, casing: 'lower' })}${faker.string.numeric(4)}!`,
    ...overrides,
  };
}
