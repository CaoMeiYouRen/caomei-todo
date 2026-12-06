import { resolve } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

const databaseUrl = `sqlite://${resolve(process.cwd(), 'data/caomei-todo.sqlite')}`

export default defineConfig({
    testDir: './tests/e2e',
    timeout: 60_000,
    fullyParallel: false,
    use: {
        baseURL: 'http://127.0.0.1:3000',
        trace: 'retain-on-failure',
        ...devices['Desktop Chrome'],
    },
    webServer: {
        command: 'pnpm build && pnpm preview',
        url: 'http://127.0.0.1:3000',
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        env: {
            NODE_ENV: 'production',
            DATABASE_URL: databaseUrl,
            SESSION_SECRET: 'visual-baseline-secret-0123456789abcdef',
            ALLOW_REGISTRATION: 'false',
        },
    },
})
