import { defineConfig, devices, type ReporterDescription } from '@playwright/test';
import { env } from './config/env';
import { API_ROUTES } from './src/config/routes';

const CI = !!process.env.CI;
// Set by `npm run test:unit`: self-tests need no Rolnopol, so never start or check it.
const NO_APP = process.env.NO_APP === '1';

const reporters: ReporterDescription[] = [
  ['list'],
  ['html', { open: 'never' }],
  ['junit', { outputFile: 'test-results/junit.xml' }],
  ...(CI ? ([['github'], ['blob']] as ReporterDescription[]) : []),
];

export default defineConfig({
  globalSetup: './config/global-setup.ts',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 2 : 0,
  workers: env.WORKERS ?? (CI ? 2 : undefined),
  reporter: reporters,
  use: {
    baseURL: env.BASE_URL,
    testIdAttribute: 'data-testid',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  webServer:
    env.START_APP && !NO_APP
      ? {
          command: 'node scripts/start-app.mjs',
          env: { APP_DIR: env.APP_DIR, SYNTHETIC_TOKEN: env.SYNTHETIC_TOKEN },
          url: env.API_BASE_URL + API_ROUTES.health,
          reuseExistingServer: !CI,
          timeout: 120_000,
        }
      : undefined,
  projects: [
    { name: 'unit', testDir: './tests/unit' },
    { name: 'api', testDir: './tests/api' },
    { name: 'ui-chromium', testDir: './tests/ui', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'mocked',
      testDir: './tests/mocked',
      // Service-worker requests bypass Playwright routing, so they could reach a real backend.
      use: { ...devices['Desktop Chrome'], serviceWorkers: 'block' },
    },
  ],
});
