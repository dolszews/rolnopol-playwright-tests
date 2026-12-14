import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const SCRIPT = resolve('scripts/setup-app.mjs');

// Every folder exists, so the script reports the one it picked instead of cloning into it.
const cases = [
  { source: 'the default', envFile: '', shell: undefined, args: [], picked: 'rolnopol' },
  { source: 'an env file', envFile: 'APP_DIR=../from-file', shell: undefined, args: [], picked: 'from-file' },
  {
    source: 'the shell over an env file',
    envFile: 'APP_DIR=../from-file',
    shell: '../from-shell',
    args: [],
    picked: 'from-shell',
  },
  {
    source: 'the argument over the rest',
    envFile: 'APP_DIR=../from-file',
    shell: '../from-shell',
    args: ['../from-arg'],
    picked: 'from-arg',
  },
];

test.describe('setup-app', () => {
  for (const { source, envFile, shell, args, picked } of cases) {
    test(`takes the Rolnopol folder from ${source}`, ({}, testInfo) => {
      const cwd = testInfo.outputPath('framework');
      for (const dir of ['framework', 'rolnopol', 'from-file', 'from-shell', 'from-arg']) {
        mkdirSync(testInfo.outputPath(dir), { recursive: true });
      }
      writeFileSync(testInfo.outputPath('framework', '.env.local'), envFile);

      const { stdout, status } = spawnSync(process.execPath, [SCRIPT, ...args], {
        cwd,
        encoding: 'utf8',
        env: { ...process.env, TEST_ENV: 'local', APP_DIR: shell },
      });

      expect(stdout).toContain(`${testInfo.outputPath(picked)} already exists`);
      expect(status).toBe(0);
    });
  }
});
