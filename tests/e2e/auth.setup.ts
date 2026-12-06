import { test as setup } from '@playwright/test'

export const AUTH_FILE = 'tests/e2e/.auth/user.json'

/**
 * 通过真实登录页建立会话，供其余 e2e 用例复用，避免触发登录限流。
 */
setup('登录并保存会话', async ({ page }) => {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('邮箱').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
    await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 })
    await page.context().storageState({ path: AUTH_FILE })
})
