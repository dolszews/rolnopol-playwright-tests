import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { assertAppReachable } from '@config/health-check';

function startServer(status: number): Promise<{ server: Server; url: string }> {
  const server = createServer((_req, res) => res.writeHead(status).end('{}'));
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
});
