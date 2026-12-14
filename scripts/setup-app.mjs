// Usage: `npm run app:setup [-- <dir>]` (default: APP_DIR or ../rolnopol). An existing folder is left untouched.
import { execFileSync, execSync } from 'node:child_process';
import console from 'node:console';
import { appendFileSync, copyFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { env } from '../config/env.ts';

const REPO = 'https://github.com/jaktestowac/rolnopol';
const WORKFLOW = join(import.meta.dirname, '..', '.github', 'workflows', 'e2e.yml');

// Read from the CI workflow, so local setup and CI always use the same Rolnopol commit.
const ref = /ROLNOPOL_REF:.*'([0-9a-f]{40})'/.exec(readFileSync(WORKFLOW, 'utf8'))?.[1];
if (!ref) {
  console.error(`No pinned Rolnopol commit (ROLNOPOL_REF) found in ${WORKFLOW}`);
  process.exit(1);
}

const dir = resolve(process.argv[2] ?? process.env.APP_DIR ?? '../rolnopol');
if (existsSync(dir)) {
  console.log(`${dir} already exists; left as it is. Delete it to set it up again at ${ref.slice(0, 7)}.`);
  process.exit(0);
}

console.log(`Cloning Rolnopol at ${ref.slice(0, 7)} into ${dir}`);
try {
  execFileSync('git', ['clone', '--quiet', REPO, dir], { stdio: 'inherit' });
  execFileSync('git', ['-C', dir, 'checkout', '--quiet', '--detach', ref], { stdio: 'inherit' });
  // Through a shell: on Windows npm is npm.cmd, which execFile cannot start.
  execSync('npm ci --no-audit --no-fund', { cwd: dir, stdio: 'inherit' });
  copyFileSync(join(dir, '.env.example'), join(dir, '.env'));
  // Lifts Rolnopol's API rate limit for the suite's API clients.
  appendFileSync(join(dir, '.env'), `\nSYNTHETIC_TOKEN=${env.SYNTHETIC_TOKEN}\n`);
} catch (error) {
  // A half-installed folder would be skipped as "already exists" on the next run.
  rmSync(dir, { recursive: true, force: true });
  console.error(`Setup failed, ${dir} removed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

console.log(`Rolnopol is ready in ${dir}. Start it (npm start there) and run \`npm test\`,
or let Playwright start it for the run: \`npm run test:with-app\`.`);
