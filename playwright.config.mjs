import { defineConfig } from '@playwright/test'

const port = Number(process.env.TEST_PORT || 4175)
export default defineConfig({
  testDir: './tests',
  outputDir: 'artifacts/test-results',
  use: { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }, baseURL: 'http://127.0.0.1:' + port, viewport: { width: 1440, height: 900 } },
  webServer: { command: 'node server/index.mjs', url: 'http://127.0.0.1:' + port + '/api/years', env: { PORT: String(port) } },
})
