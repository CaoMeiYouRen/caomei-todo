import { expect, test } from '@playwright/test'

test('日历视图渲染、切换与任务跳转', async ({ page }) => {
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
