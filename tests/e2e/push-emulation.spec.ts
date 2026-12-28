import { expect, test } from '@playwright/test'
import { gotoHydrated } from './hydration'

test.skip(process.env.E2E_WEB_PUSH !== '1', '需要 VAPID 与支持 Web Push 的 Chrome 环境；设置 E2E_WEB_PUSH=1 后运行')
test.use({ permissions: ['notifications'] })

test('Chrome 手机端模拟完成 Web Push 订阅与测试提醒', async ({ page, context }) => {
    const projectName = test.info().project.name
    test.skip(Boolean(projectName) && projectName !== 'mobile-chromium', '只在桌面 Chrome 手机端模拟项目运行')
    await context.grantPermissions(['notifications'], { origin: 'http://127.0.0.1:3000' })
    await gotoHydrated(page, '/login')
    await page.getByLabel('邮箱').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
    await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 })

    await gotoHydrated(page, '/settings')
    await page.getByRole('button', { name: '启用通知' }).click()
    await expect(page.getByRole('button', { name: '关闭通知' })).toBeVisible({ timeout: 20_000 })

    const endpoint = await page.evaluate(async () => {
        const registrations = await navigator.serviceWorker.getRegistrations()
        const registration = registrations.find((item) => new URL(item.scope).pathname === '/push/')
        const subscription = await registration?.pushManager.getSubscription()
        return subscription?.endpoint ?? ''
    })
    expect(endpoint).toBeTruthy()

    await page.locator('.notify-inline select').selectOption('webpush')
    await page.locator('.notify-inline').getByRole('button', { name: '发送测试提醒' }).click()
    await expect(page.getByText('测试提醒已发送')).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('.notify-delivery').first()).toContainText('sent')
})
