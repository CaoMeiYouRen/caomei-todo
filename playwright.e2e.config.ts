import { resolve } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

const databaseUrl = `sqlite://${resolve(process.cwd(), 'data/caomei-todo-e2e.sqlite')}`
const authFile = resolve(process.cwd(), 'tests/e2e/.auth/user.json')
const setupProject = /auth\.setup\.ts/

export default defineConfig({
    testDir: './tests/e2e',
    timeout: 60_000,
    fullyParallel: false,
    workers: 1,
    use: {
        baseURL: 'http://127.0.0.1:3000',
        trace: 'retain-on-failure',
    },
    projects: [
        { name: 'setup', testMatch: setupProject },
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'], storageState: authFile },
            dependencies: ['setup'],
            testIgnore: setupProject,
        },
        {
            name: 'firefox',
            use: { ...devices['Desktop Firefox'], storageState: authFile },
            dependencies: ['setup'],
            testIgnore: setupProject,
        },
        {
            name: 'webkit',
            use: { ...devices['Desktop Safari'], storageState: authFile },
            dependencies: ['setup'],
            testIgnore: setupProject,
        },
        {
            name: 'mobile-chromium',
            use: { ...devices['Pixel 7'], storageState: authFile },
            dependencies: ['setup'],
            testIgnore: setupProject,
        },
    ],
    webServer: {
        command: 'node scripts/reset-e2e-db.mjs && pnpm build && pnpm exec tsx scripts/create-user.ts --email admin@example.com --password admin-test-password --name Admin && pnpm preview',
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
            VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY ?? '',
            VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY ?? '',
            VAPID_SUBJECT: process.env.VAPID_SUBJECT ?? 'mailto:admin@example.com',
            ALLOW_REGISTRATION: 'false',
            AUTH_RATE_LIMIT_MAX: '10000',
            AUTH_SIGNUP_RATE_LIMIT_MAX: '10000',
        },
    },
})
