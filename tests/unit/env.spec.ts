import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { loadEnv } from '@config/env';

function dirWith(files: Record<string, string> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'rolnopol-env-'));
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  return dir;
}

function withProcessEnv(key: string, value: string, fn: () => void): void {
  const previous = process.env[key];
  process.env[key] = value;
  try {
    fn();
  } finally {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
}

test.describe('loadEnv', () => {
  test('falls back to local defaults when no env file exists', () => {
    const env = loadEnv('local', dirWith());
    expect(env.TEST_ENV).toBe('local');
    expect(env.BASE_URL).toBe('http://localhost:3000');
    expect(env.API_BASE_URL).toBe(env.BASE_URL);
    expect(env.START_APP).toBe(false);
  });

  test('reads values from .env.<name>', () => {
    const dir = dirWith({ '.env.staging': 'BASE_URL=https://staging.example.com\nSTART_APP=false\n' });
    const env = loadEnv('staging', dir);
    expect(env.BASE_URL).toBe('https://staging.example.com');
    expect(env.API_BASE_URL).toBe('https://staging.example.com');
  });

  test('strips trailing slashes so paths can be appended safely', () => {
    const dir = dirWith({
      '.env.staging': 'BASE_URL=https://staging.example.com/\nAPI_BASE_URL=https://api.example.com//\n',
    });
    const env = loadEnv('staging', dir);
    expect(env.BASE_URL).toBe('https://staging.example.com');
    expect(env.API_BASE_URL).toBe('https://api.example.com');
  });

  test('rejects an invalid BASE_URL with a readable message', () => {
    const dir = dirWith({ '.env.ci': 'BASE_URL=not-a-url\n' });
    expect(() => loadEnv('ci', dir)).toThrow(/Invalid test env "ci".*BASE_URL/);
  });

  test('process.env overrides file values', () => {
    const dir = dirWith({ '.env.local': 'BASE_URL=http://from-file:3000\n' });
    withProcessEnv('BASE_URL', 'http://from-process:4000', () => {
      expect(loadEnv('local', dir).BASE_URL).toBe('http://from-process:4000');
    });
  });

  test('parses START_APP and WORKERS from strings', () => {
    const dir = dirWith({ '.env.ci': 'START_APP=true\nWORKERS=3\n' });
    const env = loadEnv('ci', dir);
    expect(env.START_APP).toBe(true);
    expect(env.WORKERS).toBe(3);
  });
});
