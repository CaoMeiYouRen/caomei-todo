import { expect, test } from '@playwright/test'
import { gotoHydrated } from './hydration'

test('移动壳触摸目标与拖拽边界', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let listId = ''
    let taskId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 触摸 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: { title: `触摸任务 ${suffix}` },
        })).json() as { id: string }
        taskId = task.id

        await page.setViewportSize({ width: 390, height: 844 })
        await gotoHydrated(page, `/lists/${listId}`)
        const row = page.locator('.task-item').filter({ hasText: suffix })
        await expect(row).toBeVisible()

        for (const selector of ['.task-item__check', '.task-item__star', '.task-item__drag']) {
            const box = await row.locator(selector).boundingBox()
            expect(box?.width ?? 0).toBeGreaterThanOrEqual(44)
            expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
        }

        await expect(row.locator('[class*="swipe"]')).toHaveCount(0)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
        expect(overflow).toBe(false)

        await row.getByRole('button', { name: '完成任务' }).click()
        await expect(page.locator('.completed-toggle')).toBeVisible()
        const tasks = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as Array<{ id: string, status: string }>
        expect(tasks.find((item) => item.id === taskId)?.status).toBe('done')
    } finally {
        if (taskId) {
            await page.request.delete(`/api/tasks/${taskId}`)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
