import { randomBytes } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { defineConfig, devices } from '@playwright/test'

// Every run starts the real services on an empty SQLite database. The workers
// load this file too, and inherit these from the main process.
const dataDir = (process.env.E2E_DATA_DIR ??= mkdtempSync(path.join(tmpdir(), 'notomate-e2e-')))
const secret = (process.env.E2E_APP_SECRET ??= randomBytes(32).toString('hex'))

const api = {
  APP_SECRET: secret,
  DB_DRIVER: 'sqlite3',
  DB_DSN: path.join(dataDir, 'notomate.db'),
  STORAGE_TYPE: 'local',
  STORAGE_ROOT: path.join(dataDir, 'uploads'),
  UPLOAD_TMP_DIR: path.join(dataDir, 'uploads-tmp'),
  SEARCH_SCAN_INTERVAL_SECONDS: '1',
}

// The ports are those Vite proxies to (web/vite.config.ts). A service already
// on one of them is not reused: it may hold someone's real notes.
const service = { reuseExistingServer: false, timeout: 180_000, stderr: 'pipe' as const }

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'en-US',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: 'owner.setup.ts' },
    { name: 'chromium', use: devices['Desktop Chrome'], dependencies: ['setup'] },
  ],
  webServer: [
    { ...service, name: 'api', command: 'go run ./cmd/api', cwd: '../api', port: 8080, env: { ...api, PORT: '8080', GRPC_PORT: '50051' } },
    { ...service, name: 'search-indexer', command: 'go run ./cmd/indexer', cwd: '../api', wait: { stderr: /Starting Notomate search indexer/ }, env: api },
    { ...service, name: 'collab', command: 'node src/index.js', cwd: '../collab', port: 3000, env: { APP_SECRET: secret, PORT: '3000', GRPC_ADDR: 'localhost:50051' } },
    { ...service, name: 'messaging', command: 'node src/index.js', cwd: '../messaging', port: 4000, env: { APP_SECRET: secret, PORT: '4000', GRPC_ADDR: 'localhost:50051' } },
    // The production build: run `npm run build` in web first.
    { ...service, name: 'web', command: 'npx vite preview --port 4173 --strictPort', cwd: '../web', url: 'http://localhost:4173' },
  ],
})
