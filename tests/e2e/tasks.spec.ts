import { expect, test } from '@playwright/test'
import { gotoHydrated } from './hydration'

interface TaskResponse {
    id: string
    status: string
    importance: number
    dueAt: string | null
    steps: Array<{ done: boolean }>
}

test('任务与步骤 CRUD、完成与到期', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let listId = ''
    let taskId = ''

    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 任务列表 ${suffix}` },
        })).json() as { id: string }
        listId = list.id

        await gotoHydrated(page, `/lists/${listId}`)
        const input = page.getByLabel('快捷添加任务标题')
        await input.fill('E2E 任务 A')
        await input.press('Enter')
        await expect(page.locator('.task-item')).toHaveCount(1)

        await page.locator('.task-item__star').first().click()
        await page.locator('.task-item__main').first().click()
        await expect(page.locator('.task-detail')).toBeVisible()

        await page.getByLabel('新步骤').fill('E2E 步骤')
        await page.getByLabel('新步骤').press('Enter')
        await expect(page.locator('.step-item')).toHaveCount(1)
        await page.locator('.step-item__check').first().click()

        // 到期用日期选择器设置，默认空；点「今天」后选择器与相对提示都更新。
        await expect(page.locator('.task-detail__due-picker')).toContainText('选择日期')
        await page.locator('.task-detail__due-actions').getByRole('button', { name: '今天', exact: true }).click()
        await expect(page.locator('.task-detail__due-hint')).toHaveText('今天')
        await page.locator('.task-detail__check').click()

        const isDesktop = (page.viewportSize()?.width ?? 0) >= 1024
        if (isDesktop) {
            await expect(page.locator('.completed-toggle')).toContainText('已完成 1')
        } else {
            await page.goto(`/lists/${listId}`)
            await expect(page.locator('.completed-toggle')).toContainText('已完成 1')
        }

        const tasks = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as TaskResponse[]
        expect(tasks).toHaveLength(1)
        taskId = tasks[0]!.id
        expect(tasks[0]?.status).toBe('done')
        expect(tasks[0]?.importance).toBe(1)
        expect(tasks[0]?.dueAt).toBeTruthy()
        expect(tasks[0]?.steps[0]?.done).toBe(true)
    } finally {
        if (taskId) {
            await page.request.delete(`/api/tasks/${taskId}`)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
