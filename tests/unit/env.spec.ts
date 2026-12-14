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

/** Tests pass their own variables, so values exported in the developer's shell cannot leak in. */
const NO_SHELL_VARS = {};

test.describe('loadEnv', () => {
  test('falls back to local defaults when no env file exists', () => {
    const env = loadEnv('local', dirWith(), NO_SHELL_VARS);
    expect(env.TEST_ENV).toBe('local');
    expect(env.BASE_URL).toBe('http://localhost:3000');
    expect(env.API_BASE_URL).toBe(env.BASE_URL);
    expect(env.START_APP).toBe(false);
  });

  test('reads values from .env.<name>', () => {
    const dir = dirWith({ '.env.staging': 'BASE_URL=https://staging.example.com\nSTART_APP=false\n' });
    const env = loadEnv('staging', dir, NO_SHELL_VARS);
    expect(env.BASE_URL).toBe('https://staging.example.com');
    expect(env.API_BASE_URL).toBe('https://staging.example.com');
  });

  test('strips trailing slashes so paths can be appended safely', () => {
    const dir = dirWith({
      '.env.staging': 'BASE_URL=https://staging.example.com/\nAPI_BASE_URL=https://api.example.com//\n',
    });
    const env = loadEnv('staging', dir, NO_SHELL_VARS);
    expect(env.BASE_URL).toBe('https://staging.example.com');
    expect(env.API_BASE_URL).toBe('https://api.example.com');
  });

  test('rejects an invalid BASE_URL with a readable message', () => {
    const dir = dirWith({ '.env.ci': 'BASE_URL=not-a-url\n' });
    expect(() => loadEnv('ci', dir, NO_SHELL_VARS)).toThrow(/Invalid test env "ci".*BASE_URL/);
  });

  test('rejects a BASE_URL with a path: page.goto() would drop it, and Rolnopol needs the host root', () => {
    const dir = dirWith({ '.env.ci': 'BASE_URL=http://localhost:3000/app\n' });
    expect(() => loadEnv('ci', dir, NO_SHELL_VARS)).toThrow(/BASE_URL – .*no path/);
  });

  test('keeps a path in API_BASE_URL, which the API clients append to', () => {
    const dir = dirWith({ '.env.local': 'API_BASE_URL=https://proxy.example.com/rolnopol/\n' });
    expect(loadEnv('local', dir, NO_SHELL_VARS).API_BASE_URL).toBe('https://proxy.example.com/rolnopol');
  });

  // A non-local run must name its target: the default and a shared .env point at the local app, so a
  // forgotten .env.staging would silently test localhost instead of staging.
  test('a non-local env without its own BASE_URL fails instead of falling back to localhost', () => {
    expect(() => loadEnv('staging', dirWith(), NO_SHELL_VARS)).toThrow(
      /Invalid test env "staging": BASE_URL must be set in \.env\.staging or the shell/,
    );
  });

  test('a mistyped TEST_ENV is reported as unknown, not as a missing BASE_URL', () => {
    expect(() => loadEnv('stagng', dirWith(), NO_SHELL_VARS)).toThrow(
      /^Invalid test env "stagng": TEST_ENV must be one of local, ci, staging$/,
    );
  });

  test('a BASE_URL in the shared .env does not count as the target of a non-local env', () => {
    const dir = dirWith({ '.env': 'BASE_URL=http://localhost:3000\n' });
    expect(() => loadEnv('staging', dir, NO_SHELL_VARS)).toThrow(/BASE_URL must be set in \.env\.staging/);
  });

  test('a non-local env accepts BASE_URL from the shell', () => {
    const env = loadEnv('staging', dirWith(), { BASE_URL: 'https://staging.example.com' });
    expect(env.BASE_URL).toBe('https://staging.example.com');
  });

  test('process.env overrides file values', () => {
    const dir = dirWith({ '.env.local': 'BASE_URL=http://from-file:3000\n' });
    const env = loadEnv('local', dir, { BASE_URL: 'http://from-process:4000' });
    expect(env.BASE_URL).toBe('http://from-process:4000');
  });

  test('reads a plain .env as the base layer', () => {
    const dir = dirWith({ '.env': 'BASE_URL=http://from-dot-env:3000\n' });
    expect(loadEnv('local', dir, NO_SHELL_VARS).BASE_URL).toBe('http://from-dot-env:3000');
  });

  test('.env.<name> overrides the plain .env', () => {
    const dir = dirWith({
      '.env': 'BASE_URL=http://from-dot-env:3000\nWORKERS=5\n',
      '.env.local': 'BASE_URL=http://from-local:3000\n',
    });
    const env = loadEnv('local', dir, NO_SHELL_VARS);
    expect(env.BASE_URL).toBe('http://from-local:3000');
    expect(env.WORKERS).toBe(5);
  });

  test('parses START_APP and WORKERS from strings', () => {
    const dir = dirWith({ '.env.local': 'START_APP=true\nWORKERS=3\n' });
    const env = loadEnv('local', dir, NO_SHELL_VARS);
    expect(env.START_APP).toBe(true);
    expect(env.WORKERS).toBe(3);
  });

  test('reads SYNTHETIC_TOKEN, with a default that needs no setup', () => {
    expect(loadEnv('local', dirWith(), NO_SHELL_VARS).SYNTHETIC_TOKEN).not.toBe('');
    const dir = dirWith({ '.env': 'SYNTHETIC_TOKEN=my-token\n' });
    expect(loadEnv('local', dir, NO_SHELL_VARS).SYNTHETIC_TOKEN).toBe('my-token');
  });
});
