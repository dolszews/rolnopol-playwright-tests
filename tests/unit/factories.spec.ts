import { expect, test } from '@playwright/test';
import { buildField } from '@src/data/factories/field.factory';
import { buildUser } from '@src/data/factories/user.factory';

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
