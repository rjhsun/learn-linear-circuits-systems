import { defineConfig, devices } from '@playwright/test';

const origin = 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './tests/browser',
  use: { baseURL: origin },
  webServer: {
    command: 'pnpm exec vite preview --host 127.0.0.1 --port 4173 --strictPort',
    url: origin + '/learn-linear-circuits-systems/',
    reuseExistingServer: true,
  },
  projects: [
    { name: 'desktop-chromium', use: devices['Desktop Chrome'] },
    { name: 'mobile-webkit', use: { ...devices['iPhone 13 Mini'], browserName: 'webkit' } },
  ],
});
