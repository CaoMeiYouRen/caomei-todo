import { expect, test, type Page } from '@playwright/test'
import { gotoHydrated, waitForHydration } from './hydration'

/**
 * 种子数据：一个当天 10:00–11:00 的任务，返回 id 供清理。
 */
async function seedCalendarTask(page: Page, suffix: string, keyword: string) {
    const list = await (await page.request.post('/api/lists', {
        data: { name: `E2E 日历 ${suffix}` },
    })).json() as { id: string }
    const start = new Date()
    start.setHours(10, 0, 0, 0)
    const end = new Date(start.getTime() + 60 * 60 * 1000)
    const task = await (await page.request.post(`/api/lists/${list.id}/tasks`, {
        data: { title: keyword, scheduledStart: start.toISOString(), scheduledEnd: end.toISOString() },
    })).json() as { id: string }
    return { listId: list.id, taskId: task.id }
}

test('日历事件点击与键盘跳转到详情', async ({ page }) => {
    const suffix = Date.now().toString(36)
    const keyword = `E2E日历${suffix}`
    const { listId, taskId } = await seedCalendarTask(page, suffix, keyword)
    try {
        await gotoHydrated(page, '/calendar')
        const event = page.locator('.calendar-event').filter({ hasText: keyword })
        await expect(event).toBeVisible()
        await event.click()
        await page.waitForURL(new RegExp(`/tasks/${taskId}`), { timeout: 15_000 })

        await gotoHydrated(page, '/calendar')
        const keyboardEvent = page.locator('.calendar-event').filter({ hasText: keyword })
        await keyboardEvent.focus()
        await page.keyboard.press('Enter')
        await page.waitForURL(new RegExp(`/tasks/${taskId}`), { timeout: 15_000 })
    } finally {
        await page.request.delete(`/api/tasks/${taskId}`).catch(() => undefined)
        await page.request.delete(`/api/lists/${listId}`).catch(() => undefined)
    }
})

test('日历月网格与 320 宽度无溢出', async ({ page }) => {
    // 从周视图切到月视图：验证视图切换与 42 格网格。
    await gotoHydrated(page, '/calendar?view=week')
    await expect(page.locator('.week-day')).toHaveCount(7)
    await page.getByRole('button', { name: '月', exact: true }).click()
    await expect(page.locator('.month-day')).toHaveCount(42)

    await page.setViewportSize({ width: 320, height: 720 })
    await page.goto('/calendar?view=week')
    await expect(page.locator('.week-day')).toHaveCount(7)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    expect(overflow).toBe(false)
})

test('周开始偏好影响周标题与月网格', async ({ page }) => {
    await page.request.put('/api/settings/preferences', { data: { weekStartsOn: 'sunday' } })
    try {
        await page.goto('/calendar?date=2026-12-09&view=week')
        await expect(page.locator('.week-day__weekday').first()).toHaveText('周日')
        await expect(page.locator('.week-day__weekday').last()).toHaveText('周六')
        await expect(page.locator('.calendar-toolbar__heading h1')).toHaveText('12月6日 – 12月12日')

        await page.reload()
        await waitForHydration(page)
        await expect(page.locator('.week-day__weekday').first()).toHaveText('周日')

        await page.getByRole('button', { name: '月', exact: true }).click()
        await expect(page.locator('.month-day')).toHaveCount(42)
        await expect(page.locator('.month-day__number').first()).toHaveText('29')
        await expect(page.locator('.month-day__number').last()).toHaveText('9')
        // 周日开始：11 月 29/30 与 1 月 1–9 共 11 格跨月灰显。
        await expect(page.locator('.month-day--outside')).toHaveCount(11)
    } finally {
        await page.request.put('/api/settings/preferences', { data: { weekStartsOn: 'monday' } })
    }
})

test('设置页切换周开始后日历立即生效', async ({ page }) => {
    const narrow = (page.viewportSize()?.width ?? 0) < 1024

    await page.request.put('/api/settings/preferences', { data: { weekStartsOn: 'monday' } })
    try {
        await page.goto('/settings')
        await page.waitForLoadState('networkidle')
        await page.waitForTimeout(400)
        await page.getByLabel('每周开始于').click()
        await Promise.all([
            page.waitForResponse((response) => response.url().includes('/api/settings/preferences') && response.request().method() === 'PUT'),
            page.locator('[role="listbox"]:visible').getByRole('option', { name: '周日' }).click(),
        ])

        // 窄屏隐藏桌面侧栏，日历入口在抽屉里；两条路径都保持 SPA 点击。
        if (narrow) {
            await page.getByRole('button', { name: '打开导航' }).click()
            await page.getByRole('dialog').getByRole('link', { name: '日历', exact: true }).click()
        } else {
            await page.locator('.app-sidebar').getByRole('link', { name: '日历', exact: true }).click()
        }
        await page.waitForURL(/\/calendar/)
        await expect(page.locator('.week-day__weekday').first()).toHaveText('周日')
    } finally {
        await page.request.put('/api/settings/preferences', { data: { weekStartsOn: 'monday' } })
    }
})
