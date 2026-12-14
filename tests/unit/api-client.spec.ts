import { expect, test, type APIRequestContext } from '@playwright/test';
import { env } from '@config/env';
import { expectData } from '@src/api/expectData';
import { FieldsApi } from '@src/api/FieldsApi';

/** A request context that answers every call with one canned response. */
function fakeRequest(status: number, text: string): APIRequestContext {
  return {
    fetch: () =>
      Promise.resolve({
        status: () => status,
        ok: () => status >= 200 && status < 300,
        text: () => Promise.resolve(text),
      }),
  } as unknown as APIRequestContext;
}

test.describe('BaseApiClient response parsing', () => {
  test('an empty 2xx body counts as success, not as a non-JSON failure', async () => {
    const res = await new FieldsApi(fakeRequest(204, '')).remove(1);
    expect(res).toMatchObject({ status: 204, body: { success: true } });
    expect(res.body.error).toBeUndefined();
  });

  test('an empty error body keeps success false', async () => {
    const res = await new FieldsApi(fakeRequest(502, '')).remove(1);
    expect(res.body.success).toBe(false);
  });

  test('a non-JSON body is reported readably', async () => {
    const res = await new FieldsApi(fakeRequest(502, '<html>Bad gateway</html>')).remove(1);
    expect(res.body).toMatchObject({ success: false, error: 'Non-JSON response: <html>Bad gateway</html>' });
  });
});

test.describe('BaseApiClient headers', () => {
  async function sentHeaders(token?: string): Promise<Record<string, string> | undefined> {
    let sent: Record<string, string> | undefined;
    const request = {
      fetch: (_url: string, options: { headers?: Record<string, string> }) => {
        sent = options.headers;
        return Promise.resolve({ status: () => 200, ok: () => true, text: () => Promise.resolve('{}') });
      },
    } as unknown as APIRequestContext;
    await new FieldsApi(request, token).list();
    return sent;
  }

  test('sends the synthetic token next to the user token', async () => {
    expect(await sentHeaders('user-token')).toEqual({
      token: 'user-token',
      'X-Synthetic-Token': env.SYNTHETIC_TOKEN,
    });
  });

  test('an anonymous client sends no user token', async () => {
    expect(await sentHeaders()).toEqual({ 'X-Synthetic-Token': env.SYNTHETIC_TOKEN });
  });
});

test.describe('FieldsApi.findByName', () => {
  test('finds a field in the list', async () => {
    const list = JSON.stringify({ success: true, data: [{ id: 1, name: 'A', area: 2 }] });
    expect(await new FieldsApi(fakeRequest(200, list)).findByName('A')).toMatchObject({ id: 1 });
  });

  test('throws when the list is not an array, instead of reporting "not found"', async () => {
    const paginated = JSON.stringify({ success: true, data: { data: [], pagination: {} } });
    await expect(new FieldsApi(fakeRequest(200, paginated)).findByName('A')).rejects.toThrow(
      /Listing fields returned no array/,
    );
  });

  test('throws on a failed list request', async () => {
    await expect(new FieldsApi(fakeRequest(500, '{}')).findByName('A')).rejects.toThrow(/HTTP 500/);
  });
});

test.describe('expectData', () => {
  test('returns the data of a response', () => {
    const res = { status: 200, body: { success: true, timestamp: '', data: { id: 1 } } };
    expect(expectData(res)).toEqual({ id: 1 });
  });

  test('fails with the label and the body when data is missing', () => {
    const res = { status: 201, body: { success: false, timestamp: '', error: 'Boom' } };
    expect(() => expectData(res, 'create field')).toThrow(/create field returned no data: .*"error":"Boom"/);
  });

  test('fails on null data too, instead of returning null as the payload', () => {
    const res = { status: 200, body: { success: true, timestamp: '', data: null } };
    expect(() => expectData(res, 'list')).toThrow(/list returned no data/);
  });
});
