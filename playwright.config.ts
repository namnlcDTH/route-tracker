import { loadEnvConfig } from '@next/env';
import { defineConfig, devices } from '@playwright/test';

loadEnvConfig(process.cwd());

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  timeout: 180_000,
  // Mọi spec dùng chung một owner: magic link mới ghi đè token cũ nên không chạy song song.
  workers: 1,
  use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:3000' },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000/login',
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'pipe',
    stderr: 'pipe',
    env: { ROUTING_PROVIDER: 'fake', PUSH_PROVIDER: 'fake', NEXT_PUBLIC_APP_URL: 'http://localhost:3000' },
  },
});
