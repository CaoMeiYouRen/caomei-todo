import { rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

const databasePath = resolve(process.cwd(), 'data/caomei-todo-sharing.sqlite')
// 每次运行使用干净数据库；只删除明确的三个数据库文件。
for (const suffix of ['', '-wal', '-shm']) {
    rmSync(`${databasePath}${suffix}`, { force: true })
}
const databaseUrl = `sqlite://${databasePath}`

export default defineConfig({
    testDir: './tests/e2e-sharing',
    timeout: 90_000,
    fullyParallel: false,
    workers: 1,
    use: {
        baseURL: 'http://127.0.0.1:3000',
        trace: 'retain-on-failure',
    },
    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] },
        },
    ],
    webServer: {
        command: 'pnpm preview',
        url: 'http://127.0.0.1:3000',
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
            NODE_ENV: 'production',
            APP_URL: 'http://127.0.0.1:3000',
            DATABASE_URL: databaseUrl,
            SESSION_SECRET: 'sharing-secret-0123456789abcdefghij',
            ENCRYPTION_KEY: 'sharing-encryption-key-0123456789',
            CRON_SECRET: 'sharing-cron-secret-0123456789',
            MCP_TOKEN_PEPPER: 'sharing-token-pepper-0123456789abcdef',
            VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY ?? '',
            VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY ?? '',
            VAPID_SUBJECT: process.env.VAPID_SUBJECT ?? 'mailto:admin@example.com',
            ALLOW_REGISTRATION: 'true',
            AUTH_RATE_LIMIT_MAX: '10000',
            AUTH_SIGNUP_RATE_LIMIT_MAX: '10000',
        },
    },
})
