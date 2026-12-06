import { expect, test } from '@playwright/test'

test('登录后进入应用', async ({ page }) => {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('用户名').fill(process.env.E2E_USERNAME ?? 'admin')
    await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'))
    await expect(page).toHaveURL(/\/$/)
    const desktopHeader = page.locator('.task-list-header')
    const header = await desktopHeader.isVisible() ? desktopHeader : page.locator('.app-mobile-nav')
    await expect(header).toBeVisible()
})
