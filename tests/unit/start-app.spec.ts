import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const SCRIPT = resolve('scripts/start-app.mjs');

const startApp = (appDir: string) =>
  spawnSync(process.execPath, [SCRIPT], {
    encoding: 'utf8',
    env: { ...process.env, APP_DIR: appDir },
  });

test.describe('start-app', () => {
  test('names app:setup when the Rolnopol folder is missing', ({}, testInfo) => {
    const dir = testInfo.outputPath('no-rolnopol');
    const { status, stderr } = startApp(dir);
    expect(stderr).toContain(`Rolnopol not found in ${dir} – run \`npm run app:setup\` first`);
    expect(status).toBe(1);
  });

  test('runs npm start in the Rolnopol folder and passes its exit code on', ({}, testInfo) => {
    const dir = testInfo.outputPath('rolnopol with space');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ scripts: { start: 'node app.js' } }));
    writeFileSync(join(dir, 'app.js'), 'console.log(`started in ${process.cwd()}`); process.exit(3);');
    const { status, stdout } = startApp(dir);
    expect(stdout).toContain(`started in ${dir}`);
    expect(status).toBe(3);
  });
});
