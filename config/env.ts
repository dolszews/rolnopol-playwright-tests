import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'dotenv';
import { z } from 'zod';

const ENV_NAMES = ['local', 'ci', 'staging'] as const;
const KEYS = ['BASE_URL', 'API_BASE_URL', 'START_APP', 'APP_DIR', 'WORKERS'] as const;

/** `z.coerce.boolean()` treats "false" as true, so parse the literal strings explicitly. */
const booleanFromString = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0', ''])])
  .transform((v) => v === true || v === 'true' || v === '1');

/** Trailing slashes are stripped so `${BASE_URL}${path}` never produces `//api/...`. */
const baseUrl = z.url().transform((url) => url.replace(/\/+$/, ''));

/**
 * The UI address must be a bare origin: `page.goto('/x')` resolves against the host root and drops any
 * path, and Rolnopol's frontend uses absolute paths (`/login.html`), so it can't be served under one.
 * `API_BASE_URL` may keep a path (e.g. behind a proxy): the API clients append routes to it.
 */
const uiBaseUrl = z
  .url()
  .refine((url) => {
    if (!URL.canParse(url)) return true; // z.url() already reports it
    const { pathname, search, hash } = new URL(url);
    return /^\/*$/.test(pathname) && !search && !hash;
  }, 'must be an origin with no path (e.g. http://localhost:3000)')
  .transform((url) => url.replace(/\/+$/, ''));

const schema = z
  .object({
    TEST_ENV: z.enum(ENV_NAMES),
    BASE_URL: uiBaseUrl,
    API_BASE_URL: baseUrl.optional(),
    START_APP: booleanFromString.default(false),
    APP_DIR: z.string().min(1).default('../rolnopol'),
    WORKERS: z.coerce.number().int().positive().optional(),
  })
  .transform((e) => ({ ...e, API_BASE_URL: e.API_BASE_URL ?? e.BASE_URL }));

export type Env = z.infer<typeof schema>;

const DEFAULTS = { BASE_URL: 'http://localhost:3000' };

/**
 * Builds the test environment from defaults < `.env` < `.env.<name>` < shell variables.
 * Reads the files but never mutates `process.env`. `shell` is injectable so tests stay hermetic.
 */
export function loadEnv(
  name: string = process.env.TEST_ENV ?? 'local',
  dir: string = process.cwd(),
  shell: NodeJS.ProcessEnv = process.env,
): Env {
  const readFile = (fileName: string): Record<string, string> => {
    const file = resolve(dir, fileName);
    return existsSync(file) ? parse(readFileSync(file)) : {};
  };
  const fromProcess = Object.fromEntries(
    KEYS.filter((k) => shell[k] !== undefined && shell[k] !== '').map((k) => [k, shell[k]]),
  );
  // Checked first, so a typo isn't reported as a missing BASE_URL in `.env.<typo>`.
  if (!(ENV_NAMES as readonly string[]).includes(name)) {
    throw new Error(`Invalid test env "${name}": TEST_ENV must be one of ${ENV_NAMES.join(', ')}`);
  }
  const fromEnvFile = readFile(`.env.${name}`);
  // The default and the shared .env point at the local app, so a non-local run must name its own target;
  // otherwise a missing .env.staging would silently run the suite against localhost.
  if (name !== 'local' && !fromEnvFile.BASE_URL && !fromProcess.BASE_URL) {
    throw new Error(`Invalid test env "${name}": BASE_URL must be set in .env.${name} or the shell`);
  }
  const merged = {
    ...DEFAULTS,
    ...readFile('.env'),
    ...fromEnvFile,
    ...fromProcess,
    TEST_ENV: name,
  };

  const result = schema.safeParse(merged);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.')} – ${i.message}`).join('; ');
    throw new Error(`Invalid test env "${name}": ${issues}`);
  }
  return result.data;
}

export const env: Env = loadEnv();
