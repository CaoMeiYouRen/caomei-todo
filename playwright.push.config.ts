import { resolve } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

const databaseUrl = `sqlite://${resolve(process.cwd(), 'data/caomei-todo.sqlite')}`

/**
 * 可选的真实 Web Push 验证：需要 VAPID 环境变量与图形会话。
 * 通过 xvfb-run -a pnpm exec playwright test --config playwright.push.config.ts 运行。
 */
export default defineConfig({
    testDir: './tests/e2e',
    testMatch: /push-emulation\.spec\.ts/,
    timeout: 120_000,
    fullyParallel: false,
    workers: 1,
    use: {
        baseURL: 'http://127.0.0.1:3000',
        trace: 'retain-on-failure',
        ...devices['Pixel 7'],
        channel: 'chrome',
        headless: false,
        launchOptions: {
            ignoreDefaultArgs: ['--disable-background-networking'],
        },
    },
    webServer: {
        command: 'pnpm build && pnpm preview',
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
            VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY ?? '',
            VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY ?? '',
            VAPID_SUBJECT: process.env.VAPID_SUBJECT ?? 'mailto:admin@example.com',
            ALLOW_REGISTRATION: 'false',
            AUTH_RATE_LIMIT_MAX: '10000',
        },
    },
})
