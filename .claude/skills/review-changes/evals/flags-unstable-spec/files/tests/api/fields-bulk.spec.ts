import { expect, test } from '@playwright/test';
import { FieldsApi } from '@src/api/FieldsApi';

let api: FieldsApi;
const created: number[] = [];

test.beforeAll(async ({ playwright }) => {
  const request = await playwright.request.newContext();
  const login = await request.post('http://localhost:3000/api/v1/login', {
    data: { email: 'farmer@test.com', password: 'Password123!' },
  });
  api = new FieldsApi(request, (await login.json()).data.token);
});

test('creates several fields', { tag: '@api' }, async ({ page }) => {
  for (const name of ['North', 'South', 'East']) {
    const res = await api.create({ name, area: 10 });
    expect(res.status).toBe(201);
    created.push(res.body.data!.id);
  }
  await page.waitForTimeout(1000);
  const list = await api.list();
  expect(list.body.data).toHaveLength(3);
  expect(list.body.data![0].name).toBe('North');
});
