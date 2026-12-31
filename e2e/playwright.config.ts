import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { defineConfig, devices } from '@playwright/test'

// Every run starts the real services on an empty SQLite database. The workers
// load this file too, and inherit these from the main process.
const dataDir = (process.env.E2E_DATA_DIR ??= mkdtempSync(path.join(tmpdir(), 'notomate-e2e-')))
const secret = (process.env.E2E_APP_SECRET ??= randomBytes(32).toString('hex'))

// Not localhost: to the browser it must be another site than the app, as real
// services are, so that SameSite cookies behave the same.
const issuer = 'http://127.0.0.1:4180'

const api = {
  APP_SECRET: secret,
  APP_PUBLIC_URL: 'http://localhost:4173',
  AUTH_OIDC_ISSUER: issuer,
  AUTH_OIDC_NAME: 'Test ID',
  AUTH_OIDC_CLIENT_ID: 'notomate',
  AUTH_OIDC_CLIENT_SECRET: 'e2e',
  DB_DRIVER: 'sqlite3',
  DB_DSN: path.join(dataDir, 'notomate.db'),
  STORAGE_TYPE: 'local',
  STORAGE_ROOT: path.join(dataDir, 'uploads'),
  UPLOAD_TMP_DIR: path.join(dataDir, 'uploads-tmp'),
  VIDEO_TMP_DIR: path.join(dataDir, 'video-tmp'),
  SEARCH_SCAN_INTERVAL_SECONDS: '1',
}

// The video encoder is optional, and does not start without ffmpeg.
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0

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
    { ...service, name: 'oidc', command: 'node fake-oidc.mjs', url: `${issuer}/keys`, env: { ISSUER: issuer } },
    { ...service, name: 'api', command: 'go run ./cmd/api', cwd: '../api', port: 8080, env: { ...api, PORT: '8080', GRPC_PORT: '50051' } },
    { ...service, name: 'search-indexer', command: 'go run ./cmd/indexer', cwd: '../api', wait: { stderr: /Starting Notomate search indexer/ }, env: api },
    ...(hasFfmpeg ? [{ ...service, name: 'video-encoder', command: 'go run ./cmd/video-encoder', cwd: '../api', wait: { stderr: /Starting Notomate video encoder/ }, env: api }] : []),
    { ...service, name: 'collab', command: 'node src/index.js', cwd: '../collab', port: 3000, env: { APP_SECRET: secret, PORT: '3000', GRPC_ADDR: 'localhost:50051' } },
    { ...service, name: 'messaging', command: 'node src/index.js', cwd: '../messaging', port: 4000, env: { APP_SECRET: secret, PORT: '4000', GRPC_ADDR: 'localhost:50051' } },
    // The production build: run `npm run build` in web first.
    { ...service, name: 'web', command: 'npx vite preview --port 4173 --strictPort', cwd: '../web', url: 'http://localhost:4173' },
  ],
})
