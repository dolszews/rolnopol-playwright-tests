import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import {
  assertAppReachable,
  assertEnvironmentReachable,
  waitForFreshRateLimitWindow,
} from '@config/health-check';
import { API_ROUTES, UI_ROUTES } from '@src/config/routes';

function startServer(
  status: number,
  seen: string[] = [],
  headers: Record<string, string> = {},
): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => {
    seen.push(req.url ?? '');
    res.writeHead(status, headers).end('{}');
  });
  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      done({ server, url: `http://127.0.0.1:${port}` });
    }),
  );
}

test.describe('assertAppReachable', () => {
  test('resolves when the health endpoint answers 2xx', async () => {
    const { server, url } = await startServer(200);
    try {
      await expect(assertAppReachable(url)).resolves.toBeUndefined();
    } finally {
      server.close();
    }
  });

  test('fails fast with a readable message when nothing listens', async () => {
    const started = Date.now();
    await expect(assertAppReachable('http://127.0.0.1:1')).rejects.toThrow(
      /Rolnopol not reachable at http:\/\/127\.0\.0\.1:1/,
    );
    expect(Date.now() - started).toBeLessThan(6_000);
  });

  test('fails when the health endpoint answers non-2xx', async () => {
    const { server, url } = await startServer(503);
    try {
      await expect(assertAppReachable(url)).rejects.toThrow(/HTTP 503/);
    } finally {
      server.close();
    }
  });

  test('keeps a path prefix in the base URL, like the API clients do', async () => {
    const seen: string[] = [];
    const { server, url } = await startServer(200, seen);
    try {
      await assertAppReachable(`${url}/rolnopol`);
      expect(seen).toEqual([`/rolnopol${API_ROUTES.health}`]);
    } finally {
      server.close();
    }
  });
});

test.describe('assertEnvironmentReachable', () => {
  test('sends only the API health check when UI and API share one address', async () => {
    const seen: string[] = [];
    const { server, url } = await startServer(200, seen);
    try {
      await assertEnvironmentReachable({ BASE_URL: url, API_BASE_URL: url });
      expect(seen).toEqual([API_ROUTES.health]);
    } finally {
      server.close();
    }
  });

  test('treats addresses that differ only in spelling as one address', async () => {
    const seen: string[] = [];
    const { server, url } = await startServer(200, seen);
    try {
      await assertEnvironmentReachable({ BASE_URL: url.replace('http:', 'HTTP:'), API_BASE_URL: url });
      expect(seen).toEqual([API_ROUTES.health]);
    } finally {
      server.close();
    }
  });

  test('also probes the UI login page when the UI has its own address', async () => {
    const apiSeen: string[] = [];
    const uiSeen: string[] = [];
    const api = await startServer(200, apiSeen);
    const ui = await startServer(200, uiSeen);
    try {
      await assertEnvironmentReachable({ BASE_URL: ui.url, API_BASE_URL: api.url });
      expect(apiSeen).toEqual([API_ROUTES.health]);
      expect(uiSeen).toEqual([UI_ROUTES.login]);
    } finally {
      api.server.close();
      ui.server.close();
    }
  });

  test('fails when the separate UI address answers 404 (BASE_URL points at the wrong service)', async () => {
    const api = await startServer(200);
    const ui = await startServer(404);
    try {
      await expect(assertEnvironmentReachable({ BASE_URL: ui.url, API_BASE_URL: api.url })).rejects.toThrow(
        /Rolnopol UI not reachable at .*HTTP 404/,
      );
    } finally {
      api.server.close();
      ui.server.close();
    }
  });

  test('fails fast when the separate UI address is down', async () => {
    const api = await startServer(200);
    try {
      await expect(
        assertEnvironmentReachable({ BASE_URL: 'http://127.0.0.1:1', API_BASE_URL: api.url }),
      ).rejects.toThrow(/Rolnopol UI not reachable at http:\/\/127\.0\.0\.1:1/);
    } finally {
      api.server.close();
    }
  });
});

test.describe('waitForFreshRateLimitWindow', () => {
  const limited = (remaining: number, reset: number, limit = 100) => ({
    'RateLimit-Limit': String(limit),
    'RateLimit-Remaining': String(remaining),
    'RateLimit-Reset': String(reset),
  });

  async function probe(status: number, headers: Record<string, string>, baseSuffix = '') {
    const seen: string[] = [];
    const waits: number[] = [];
    const logs: string[] = [];
    const { server, url } = await startServer(status, seen, headers);
    try {
      await waitForFreshRateLimitWindow(url + baseSuffix, {
        sleep: (ms) => {
          waits.push(ms);
          return Promise.resolve();
        },
        log: (message) => logs.push(message),
      });
    } finally {
      server.close();
    }
    return { seen, waits, logs };
  }

  test('starts at once when the probe opened a fresh window', async () => {
    const { seen, waits } = await probe(401, limited(99, 30));
    expect(seen).toEqual([API_ROUTES.fields]);
    expect(waits).toEqual([]);
  });

  test('waits for the reset when an earlier run used part of the window', async () => {
    const { waits, logs } = await probe(401, limited(41, 12));
    expect(waits).toEqual([13_000]);
    expect(logs.join()).toMatch(/41 of 100 .* 13 s/);
  });

  test('starts at once while enough is left for a full run', async () => {
    const { waits } = await probe(401, limited(65, 20));
    expect(waits).toEqual([]);
  });

  test('waits once fewer are left than a full run needs', async () => {
    const { waits } = await probe(401, limited(64, 20));
    expect(waits).toEqual([21_000]);
  });

  test('never waits longer than one window', async () => {
    const { waits } = await probe(401, limited(10, 600));
    expect(waits).toEqual([31_000]);
  });

  test('fails with a readable message when the probe cannot reach the app', async () => {
    await expect(waitForFreshRateLimitWindow('http://127.0.0.1:1')).rejects.toThrow(
      /Rate-limit probe of http:\/\/127\.0\.0\.1:1 failed/,
    );
  });

  test('waits for the reset when the window is used up (429)', async () => {
    const { waits } = await probe(429, limited(0, 7));
    expect(waits).toEqual([8_000]);
  });

  test('starts at once when the limiter is effectively off (NODE_ENV=test)', async () => {
    const { waits } = await probe(401, limited(999_900, 20, 1_000_000));
    expect(waits).toEqual([]);
  });

  test('starts at once when the app sends no rate-limit headers', async () => {
    const { waits } = await probe(401, {});
    expect(waits).toEqual([]);
  });

  test('keeps a path prefix in the base URL', async () => {
    const { seen } = await probe(401, limited(99, 30), '/rolnopol');
    expect(seen).toEqual([`/rolnopol${API_ROUTES.fields}`]);
  });
});
