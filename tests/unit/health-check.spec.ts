import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { assertAppReachable, assertEnvironmentReachable } from '@config/health-check';
import { API_ROUTES, UI_ROUTES } from '@src/config/routes';

function startServer(status: number, seen: string[] = []): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => {
    seen.push(req.url ?? '');
    res.writeHead(status).end('{}');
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
      await assertEnvironmentReachable({ BASE_URL: `${ui.url}/app`, API_BASE_URL: api.url });
      expect(apiSeen).toEqual([API_ROUTES.health]);
      expect(uiSeen).toEqual([`/app${UI_ROUTES.login}`]);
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
