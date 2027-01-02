import { expect, test, type Page } from '@playwright/test'

async function setPreferences(page: Page, patch: Record<string, unknown>): Promise<void> {
    const response = await page.request.put('/api/settings/preferences', { data: patch })
    expect(response.ok()).toBe(true)
}

async function resetPreferences(page: Page): Promise<void> {
    await setPreferences(page, {
        addToTop: true,
        pinImportant: false,
        confirmDelete: true,
        completionSound: false,
        shortcutsEnabled: true,
        weekStartsOn: 'monday',
    })
}

async function clickSwitch(page: Page, name: string): Promise<void> {
    await Promise.all([
        page.waitForResponse((response) => response.url().includes('/api/settings/preferences') && response.request().method() === 'PUT'),
        page.getByRole('switch', { name }).click(),
    ])
}

async function blurActiveElement(page: Page): Promise<void> {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await page.waitForTimeout(300)
}

test('快捷键开关即时放行与拦截 N / L / M / S / 斜杠', async ({ page }) => {
    await resetPreferences(page)
    let listId = ''
    try {
        await page.goto('/settings')
        await page.waitForLoadState('networkidle')
        await page.waitForTimeout(400)
        const toggle = page.getByRole('switch', { name: '启用键盘快捷键' })
        await expect(toggle).toHaveAttribute('aria-checked', 'true')

        // 设置页原地关闭，无需刷新即生效。
        await clickSwitch(page, '启用键盘快捷键')
        await expect(toggle).toHaveAttribute('aria-checked', 'false')
        await blurActiveElement(page)
        await page.keyboard.press('Alt+l')
        await page.keyboard.press('Alt+m')
        await page.keyboard.press('Alt+s')
        await page.keyboard.press('/')
        await page.waitForTimeout(400)
        expect(new URL(page.url()).pathname).toBe('/settings')

        // 原地重新开启后立即放行。
        await clickSwitch(page, '启用键盘快捷键')
        await expect(toggle).toHaveAttribute('aria-checked', 'true')
        await blurActiveElement(page)
        await page.keyboard.press('Alt+l')
        await page.waitForURL(/\/lists/, { timeout: 5_000 })

        await blurActiveElement(page)
        await page.keyboard.press('Alt+m')
        await page.waitForURL((url) => url.pathname === '/', { timeout: 5_000 })

        await blurActiveElement(page)
        await page.keyboard.press('Alt+s')
        await page.waitForURL(/\/search/, { timeout: 5_000 })

        // Alt+N 在列表页聚焦添加输入框。
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 快捷键 ${Date.now().toString(36)}` },
        })).json() as { id: string }
        listId = list.id
        await page.goto(`/lists/${listId}`)
        await page.waitForLoadState('networkidle')
        await blurActiveElement(page)
        await page.keyboard.press('Alt+n')
        await expect(page.getByLabel('快捷添加任务标题')).toBeFocused()
    } finally {
        await resetPreferences(page)
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
