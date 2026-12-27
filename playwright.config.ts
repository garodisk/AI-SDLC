import { defineConfig } from '@playwright/test';
import path from 'node:path';

// The end-to-end tests run their own API (port 8100) and web app (port 5174)
// on a database of their own, so they never touch your data or clash with `npm run dev`.
export const TEST_DB = path.join(__dirname, 'e2e', '.data', 'test.db');
const API_PORT = 8100;
const WEB_PORT = 5174;

// The API runs in test mode: it signs in the built-in test account and never contacts Supabase.
// The empty settings keep any Supabase setting in the shell out of it, and uv doesn't read `.env`.
const TEST_MODE_ENV = {
  ACCOUNTABLE_TEST_MODE: '1',
  ACCOUNTABLE_DB: TEST_DB,
  DATABASE_URL: '',
  SUPABASE_URL: '',
  SUPABASE_PUBLISHABLE_KEY: '',
  UV_NO_ENV_FILE: '1',
};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  timeout: 30_000,
  expect: { timeout: 5_000 },
  use: {
    channel: 'chrome',
    baseURL: `http://localhost:${WEB_PORT}`,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: `uv run uvicorn backend.app.main:create_app --factory --port ${API_PORT}`,
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      env: TEST_MODE_ENV,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort --bypass-lock`,
      cwd: path.join(__dirname, 'frontend'),
      url: `http://localhost:${WEB_PORT}`,
      env: { ACCOUNTABLE_API_PORT: String(API_PORT) },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
