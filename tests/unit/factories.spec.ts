import { expect, test } from '@playwright/test';
import { buildField } from '@src/data/factories/field.factory';
import { buildStaffMember } from '@src/data/factories/staff.factory';
import { buildUser, toDisplayedName } from '@src/data/factories/user.factory';

test.describe('buildUser', () => {
  test('generates 200 unique users', () => {
    const emails = Array.from({ length: 200 }, () => buildUser().email);
    expect(new Set(emails).size).toBe(200);
  });

  test('displayedName respects the 3–20 char rule', () => {
    const lengths = Array.from({ length: 50 }, () => buildUser().displayedName.length);
    expect(Math.min(...lengths)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(20);
  });

  test('displayedName only uses characters the app accepts', () => {
    const names = Array.from({ length: 200 }, () => buildUser().displayedName);
    // Mirrors Rolnopol helpers/validators.js isValidDisplayedName
    expect(names.filter((n) => !/^[a-zA-Z0-9\s\-_]{3,20}$/.test(n.trim()))).toEqual([]);
  });

  test('password has at least 12 chars mixing letters and digits', () => {
    const { password } = buildUser();
    expect(password.length).toBeGreaterThanOrEqual(12);
    expect(password).toMatch(/[a-zA-Z]/);
    expect(password).toMatch(/\d/);
  });

  test('password also passes the optional strong-password rule', () => {
    // Mirrors the registrationStrongPasswordEnabled check in Rolnopol public/js/app.js
    const passwords = Array.from({ length: 50 }, () => buildUser().password);
    expect(
      passwords.filter((p) => !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(p)),
    ).toEqual([]);
  });

  test('overrides win over generated values', () => {
    expect(buildUser({ email: 'x@y.z' }).email).toBe('x@y.z');
  });
});

test.describe('buildField', () => {
  test('generates unique, recognisable names', () => {
    const names = Array.from({ length: 200 }, () => buildField().name);
    expect(new Set(names).size).toBe(200);
    expect(names[0]).toMatch(/^QA-Field-/);
  });

  test('area is an integer between 1 and 500', () => {
    const areas = Array.from({ length: 50 }, () => buildField().area);
    expect(areas.every(Number.isInteger)).toBe(true);
    expect(Math.min(...areas)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...areas)).toBeLessThanOrEqual(500);
  });

  test('overrides win over generated values', () => {
    expect(buildField({ area: 7 }).area).toBe(7);
  });
});

test.describe('buildStaffMember', () => {
  test('generates unique, recognisable surnames', () => {
    const surnames = Array.from({ length: 200 }, () => buildStaffMember().surname);
    expect(new Set(surnames).size).toBe(200);
    expect(surnames[0]).toMatch(/^QA-Staff-/);
  });

  test('overrides win over generated values', () => {
    expect(buildStaffMember({ age: 40 }).age).toBe(40);
  });
});

/** Mirrors Rolnopol helpers/validators.js isValidDisplayedName. */
const VALID_DISPLAYED_NAME = /^[a-zA-Z0-9\s\-_]{3,20}$/;

interface DisplayedNameCase {
  /** Input before cleaning. */
  raw: string;
  /** What makes the input interesting; becomes part of the test title. */
  why: string;
}

test.describe('toDisplayedName', () => {
  // Faker's en first names all keep an ASCII letter, but another locale (or a future list) may not.
  const cases: DisplayedNameCase[] = [
    { raw: 'QA 李雷', why: 'a name with no ASCII letters (cleans to "QA")' },
    { raw: 'A 李', why: 'a name that cleans to a single character' },
    { raw: '', why: 'an empty name' },
    { raw: "QA D'angelo", why: 'a name with a stripped apostrophe' },
    { raw: 'QA Bartholomew-Maximilian', why: 'a name longer than 20 characters' },
  ];
  for (const { raw, why } of cases) {
    test(`returns a name Rolnopol accepts for ${why}`, () => {
      expect(toDisplayedName(raw)).toMatch(VALID_DISPLAYED_NAME);
    });
  }

  test('keeps a valid name as it is', () => {
    expect(toDisplayedName('QA Anna')).toBe('QA Anna');
  });
});
