import { expect, test } from '@playwright/test'
import { waitForHydration } from './hydration'

interface TaskResponse {
    id: string
    status: string
    rrule: string | null
    dueAt: string | null
    nextOccurrenceAt: string | null
}

test('重复任务完成后推进并可跳过本次', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let listId = ''
    let taskId = ''

    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 重复 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: { title: '每日站会' },
        })).json() as TaskResponse
        taskId = task.id

        const width = page.viewportSize()?.width ?? 0
        await page.goto(`/lists/${listId}`)
        await waitForHydration(page)
        await page.locator('.task-item__main').click()
        if (width < 1024) {
            await page.waitForURL(/\/tasks\//)
        }
        await expect(page.locator('.task-detail')).toBeVisible()

        await page.locator('.quick-repeat').getByRole('combobox').click()
        await page.getByRole('option', { name: '每天' }).click()

        const created = await (await page.request.get(`/api/tasks/${taskId}`)).json() as TaskResponse
        expect(created.rrule).toBe('FREQ=DAILY')
        expect(created.dueAt).toBeTruthy()

        await page.locator('.task-detail__check').click()
        await expect(page.getByRole('button', { name: '跳过本次' })).toBeVisible()

        const completed = await (await page.request.get(`/api/tasks/${taskId}`)).json() as TaskResponse
        expect(completed.status).toBe('todo')
        expect(completed.rrule).toBe('FREQ=DAILY')
        expect(completed.dueAt).not.toBe(created.dueAt)
        expect(completed.nextOccurrenceAt).toBe(completed.dueAt)

        await page.getByRole('button', { name: '跳过本次' }).click()
        await page.waitForTimeout(500)
        const skipped = await (await page.request.get(`/api/tasks/${taskId}`)).json() as TaskResponse
        expect(skipped.dueAt).not.toBe(completed.dueAt)
        expect(skipped.status).toBe('todo')
    } finally {
        if (taskId) {
            await page.request.delete(`/api/tasks/${taskId}`)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
