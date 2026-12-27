// Puts the settings in `.env` into the environment, unless they're already set there. Python
// doesn't read `.env`, so every script that starts something which needs the settings loads it
// first. A missing `.env` is fine: CI, test mode and Render have none.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const envFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env');

export function loadSettings() {
  if (existsSync(envFile)) process.loadEnvFile(envFile);
}
