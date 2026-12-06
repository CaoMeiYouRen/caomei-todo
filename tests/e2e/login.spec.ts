import { expect, test } from '@playwright/test'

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
