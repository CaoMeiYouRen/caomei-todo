import { resolve } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

const databaseUrl = `sqlite://${resolve(process.cwd(), 'data/caomei-todo-visual.sqlite')}`

export default defineConfig({
    testDir: './tests/visual',
    timeout: 300_000,
    fullyParallel: false,
    snapshotPathTemplate: 'tests/visual/__screenshots__/{arg}{ext}',
    expect: {
        toHaveScreenshot: {
            maxDiffPixelRatio: 0.003,
            animations: 'disabled',
        },
    },
    use: {
        baseURL: 'http://127.0.0.1:3000',
        trace: 'retain-on-failure',
        ...devices['Desktop Chrome'],
    },
    webServer: {
        command: 'node scripts/reset-visual-db.mjs && pnpm exec tsx scripts/create-user.ts --email admin@example.com --password admin-test-password --name Admin && pnpm build && pnpm preview',
        url: 'http://127.0.0.1:3000',
        reuseExistingServer: false,
        timeout: 180_000,
        env: {
            NODE_ENV: 'production',
            APP_URL: 'http://127.0.0.1:3000',
            DATABASE_URL: databaseUrl,
            SESSION_SECRET: 'visual-baseline-secret-0123456789abcdef',
            ENCRYPTION_KEY: 'e2e-encryption-key-0123456789',
            CRON_SECRET: 'e2e-cron-secret-0123456789',
            MCP_TOKEN_PEPPER: 'e2e-token-pepper-0123456789abcdef',
            ALLOW_REGISTRATION: 'false',
            AUTH_RATE_LIMIT_MAX: '10000',
        },
    },
})
