import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { assertAppReachable, assertEnvironmentReachable, warnWhenRateLimited } from '@config/health-check';
import { API_ROUTES, UI_ROUTES } from '@src/config/routes';

function startServer(
  status: number,
  seen: string[] = [],
  headers: Record<string, string> = {},
): Promise<{ server: Server; url: string; requests: IncomingMessage[] }> {
  const requests: IncomingMessage[] = [];
  const server = createServer((req, res) => {
    requests.push(req);
    seen.push(req.url ?? '');
    res.writeHead(status, headers).end('{}');
  });
  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      done({ server, url: `http://127.0.0.1:${port}`, requests });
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
      /Rolnopol not reachable at http:\/\/127\.0\.0\.1:1 .*npm run app:setup.*npm run test:with-app/,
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

test.describe('warnWhenRateLimited', () => {
  async function probe(headers: Record<string, string>) {
    const warnings: string[] = [];
    const { server, url, requests } = await startServer(200, [], headers);
    try {
      await warnWhenRateLimited(url, 'secret', (message) => warnings.push(message));
    } finally {
      server.close();
    }
    return { warnings, requests };
  }

  test('is silent when Rolnopol accepts the token', async () => {
    const { warnings, requests } = await probe({ 'X-Synthetic-Verified': 'true' });
    expect(requests).toHaveLength(1);
    expect(requests[0]?.headers).toMatchObject({ 'x-synthetic-token': 'secret' });
    expect(warnings).toEqual([]);
  });

  test('explains the fix when Rolnopol refuses the token', async () => {
    const { warnings } = await probe({ 'X-Synthetic-Verified': 'false' });
    expect(warnings.join()).toMatch(/100 API requests per 30 s.*SYNTHETIC_TOKEN.*restart/s);
    expect(warnings.join(), 'the token stays out of the logs').not.toContain('secret');
  });

  test('names the feature flag when Rolnopol ignores the header', async () => {
    const { warnings } = await probe({});
    expect(warnings.join()).toMatch(/100 API requests per 30 s.*syntheticMonitoringEnabled/s);
  });

  test('warns instead of stopping the run when the probe fails', async () => {
    const warnings: string[] = [];
    await warnWhenRateLimited('http://127.0.0.1:1', 'secret', (message) => warnings.push(message));
    expect(warnings.join()).toMatch(/Could not check the rate limit of http:\/\/127\.0\.0\.1:1 \(.+\)/);
  });
});
