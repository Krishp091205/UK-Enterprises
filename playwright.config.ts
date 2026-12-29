import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')

// Needs a built app (npm run build) and .env.local; reuses a server already on port 3000.
export default defineConfig({
  testDir: 'tests/browser',
  use: { baseURL: 'http://localhost:3000' },
  webServer: { command: 'npm run start', url: 'http://localhost:3000', reuseExistingServer: true },
})
