import { defineConfig } from '@playwright/test'
export default defineConfig({
  workers: 1,
  timeout: 90000,
  use: {
    baseURL: 'http://127.0.0.1:4186',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: 'node ../dist/cli.js studio --port 4186',
    url: 'http://127.0.0.1:4186',
    reuseExistingServer: false,
  },
})
