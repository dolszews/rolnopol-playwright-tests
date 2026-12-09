import { faker } from '@faker-js/faker';
import type { NewUser } from '../../api/models';

const DISPLAYED_NAME_MAX = 20;

/** Rolnopol accepts only letters, digits, spaces, hyphens and underscores in displayedName. */
function toDisplayedName(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .slice(0, DISPLAYED_NAME_MAX)
    .trim();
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
