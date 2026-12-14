// Playwright runs this (webServer) only when no Rolnopol answers yet. Setting webServer.cwd to a missing folder
// would fail with "spawn … ENOENT", which names the shell instead of the folder.
import { spawnSync } from 'node:child_process';
import console from 'node:console';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';

const dir = resolve(process.env.APP_DIR);
if (!existsSync(dir)) {
  console.error(`Rolnopol not found in ${dir} – run \`npm run app:setup\` first`);
  process.exit(1);
}

// Through a shell: on Windows npm is npm.cmd, which spawn cannot start.
const { status } = spawnSync('npm start', { cwd: dir, shell: true, stdio: 'inherit' });
process.exit(status ?? 1);
