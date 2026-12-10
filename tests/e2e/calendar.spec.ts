import { expect, test } from '@playwright/test'

test('日历视图渲染、切换与任务跳转', async ({ page }) => {
    // 链路较长（日视图 → 详情 → 键盘 → 月网格 → 320 宽度），CI 共享 runner 会接近 60s 上限。
    test.setTimeout(120_000)
    const suffix = Date.now().toString(36)
    const keyword = `E2E日历${suffix}`
    let listId = ''
    let taskId = ''

    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 日历 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const start = new Date()
        start.setHours(10, 0, 0, 0)
        const end = new Date(start.getTime() + 60 * 60 * 1000)
        const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: {
                title: keyword,
                scheduledStart: start.toISOString(),
                scheduledEnd: end.toISOString(),
            },
        })).json() as { id: string }
        taskId = task.id

        await page.goto('/calendar')
        const event = page.locator('.calendar-event').filter({ hasText: keyword })
        await expect(event).toBeVisible()

        await event.click()
        await page.waitForURL(new RegExp(`/tasks/${taskId}`))

        await page.goto('/calendar')
        const keyboardEvent = page.locator('.calendar-event').filter({ hasText: keyword })
        await keyboardEvent.focus()
        await page.keyboard.press('Enter')
        await page.waitForURL(new RegExp(`/tasks/${taskId}`))

        await page.goto('/calendar')
        await page.getByRole('button', { name: '月', exact: true }).click()
        await expect(page.locator('.month-day')).toHaveCount(42)

        await page.setViewportSize({ width: 320, height: 720 })
        await page.goto('/calendar')
        await expect(page.locator('.week-day')).toHaveCount(7)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
        expect(overflow).toBe(false)
    } finally {
        if (taskId) {
            await page.request.delete(`/api/tasks/${taskId}`)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})

test('周开始偏好影响周标题与月网格', async ({ page }) => {
    await page.request.put('/api/settings/preferences', { data: { weekStartsOn: 'sunday' } })
    try {
        await page.goto('/calendar?date=2026-12-09&view=week')
        await expect(page.locator('.week-day__weekday').first()).toHaveText('周日')
        await expect(page.locator('.week-day__weekday').last()).toHaveText('周六')
        await expect(page.locator('.calendar-toolbar__heading h1')).toHaveText('12月6日 – 12月12日')

        await page.reload()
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

        await page.locator('.app-sidebar').getByRole('link', { name: '日历', exact: true }).click()
        await page.waitForURL(/\/calendar/)
        await expect(page.locator('.week-day__weekday').first()).toHaveText('周日')
    } finally {
        await page.request.put('/api/settings/preferences', { data: { weekStartsOn: 'monday' } })
    }
})
