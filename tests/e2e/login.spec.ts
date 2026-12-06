import { expect, test } from '@playwright/test'

// 登录 / 退出用例使用独立会话，避免注销共享 storageState 影响其他用例。
test.use({ storageState: { cookies: [], origins: [] } })

test('登录后进入应用', async ({ page }) => {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('邮箱').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
    await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'))
    await expect(page).toHaveURL(/\/$/)
    await expect.poll(async () => await page.locator('.task-list-header').isVisible()
        || await page.locator('.app-mobile-nav').isVisible()).toBe(true)

    const viewport = page.viewportSize()
    if (!viewport) {
        throw new Error('测试需要固定 viewport')
    }
    if (await page.locator('.app-mobile-nav').isVisible()) {
        const menu = await page.locator('.mobile-menu-button').boundingBox()
        expect(menu).not.toBeNull()
        expect(Math.round(menu?.width ?? 0)).toBe(44)
        expect(Math.round(menu?.height ?? 0)).toBe(44)
    } else {
        const sidebar = await page.locator('.app-sidebar').boundingBox()
        const body = await page.locator('.app-body').boundingBox()
        expect(sidebar).not.toBeNull()
        expect(body).not.toBeNull()
        expect(sidebar?.y ?? -1).toBeCloseTo(0, 0)
        expect(sidebar?.height ?? 0).toBeGreaterThanOrEqual(viewport.height - 1)
        expect(body?.x ?? -1).toBeCloseTo(sidebar?.width ?? 0, 0)
        expect(body?.y ?? -1).toBeCloseTo(0, 0)
    }

    const sessionResponse = await page.request.get('/api/auth/get-session')
    expect(sessionResponse.ok()).toBe(true)
    const session = await sessionResponse.json()
    expect(session.user.email).toBe(process.env.E2E_EMAIL ?? 'admin@example.com')

    const signOut = await page.request.post('/api/auth/sign-out', {
        headers: { origin: 'http://127.0.0.1:3000' },
    })
    expect(signOut.ok()).toBe(true)
    await page.goto('/')
    await expect(page).toHaveURL(/\/login/)
})
