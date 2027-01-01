import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'examples',
  workers: 1,
  use: {
    viewport: { width: 1120, height: 680 },
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
})
