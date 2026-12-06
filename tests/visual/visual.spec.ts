import { expect, test } from '@playwright/test'

const viewports = [
    { width: 320, height: 700 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
]

const themes = ['light', 'dark'] as const

test('component and shell visual baselines', async ({ page }) => {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(500)
    await page.getByLabel('邮箱').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
    await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 })

    for (const theme of themes) {
        await page.evaluate((value) => {
            localStorage.setItem('caomei-todo-theme', value)
        }, theme)

        for (const viewport of viewports) {
            await page.setViewportSize(viewport)
            const suffix = `${viewport.width}x${viewport.height}-${theme}`

            await page.goto('/styleguide')
            await page.waitForTimeout(250)
            await expect(page.locator('.task-list-header')).toHaveScreenshot(`list-header-${suffix}.png`)
            await expect(page.locator('.task-row').first()).toHaveScreenshot(`task-row-${suffix}.png`)
            await expect(page.locator('.task-detail')).toHaveScreenshot(`task-detail-${suffix}.png`)

            await page.goto('/')
            await page.waitForTimeout(250)
            await expect(page).toHaveScreenshot(`shell-${suffix}.png`, { fullPage: true })
        }
    }
})

test('management page visual baselines', async ({ page }) => {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('邮箱').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
    await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 })

    const pages = [
        { path: '/lists', name: 'lists' },
        { path: '/search', name: 'search' },
        { path: '/settings', name: 'settings' },
    ]

    for (const theme of themes) {
        await page.evaluate((value) => {
            localStorage.setItem('caomei-todo-theme', value)
        }, theme)
        for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
            await page.setViewportSize(viewport)
            for (const item of pages) {
                await page.goto(item.path)
                await page.waitForTimeout(300)
                await expect(page).toHaveScreenshot(`page-${item.name}-${viewport.width}x${viewport.height}-${theme}.png`, { fullPage: true })
            }
        }
    }
})
