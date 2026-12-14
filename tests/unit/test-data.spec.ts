import { expect, test } from '@playwright/test';
import { buildField } from '@src/data/factories/field.factory';
import { buildUser } from '@src/data/factories/user.factory';
import { recordTestData } from '@src/fixtures/testData';

function recorded(): (string | undefined)[] {
  return test
    .info()
    .annotations.filter(({ type }) => type === 'test data')
    .map(({ description }) => description);
}

test.describe('recordTestData', () => {
  test('adds the data to the report and returns it unchanged', () => {
    const field = buildField({ name: 'QA-Field-1', area: 5 });

    expect(recordTestData('field', field)).toBe(field);

    expect(recorded()).toEqual(['field: {"name":"QA-Field-1","area":5}']);
  });

  test('keeps blank and negative values readable', () => {
    recordTestData('field', buildField({ name: '   ', area: -5 }));

    expect(recorded()).toEqual(['field: {"name":"   ","area":-5}']);
  });

  test('shows only the length of a password', () => {
    const user = buildUser();

    expect(recordTestData('user', user).password).toBe(user.password);

    const [description] = recorded();
    expect(description).toContain(user.email);
    expect(description).toContain(`"password":"<${user.password.length} characters>"`);
    expect(description).not.toContain(user.password);
  });

  test('leaves out a password that is not sent', () => {
    recordTestData('user', { ...buildUser(), password: undefined });

    expect(recorded()[0]).not.toContain('password');
  });

  test('never shows a token', () => {
    recordTestData('user', { ...buildUser(), token: 'secret-token' });

    expect(recorded()[0]).not.toContain('token');
  });
});
