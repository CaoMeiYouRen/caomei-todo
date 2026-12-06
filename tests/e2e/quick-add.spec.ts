import { expect, test } from '@playwright/test'

interface TaskResponse {
    id: string
    title: string
    importance: number
    dueAt: string | null
    tags: Array<{ name: string }>
}

test('快速添加解析日期、标签与重要', async ({ page }) => {
    const suffix = Date.now().toString(36)
    const tagName = `快速${suffix}`
    let listId = ''
    let tagId = ''

    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 快速添加 ${suffix}` },
        })).json() as { id: string }
        listId = list.id

        await page.goto(`/lists/${listId}`)
        const input = page.getByLabel('新任务标题')
        await input.fill(`明天下午 3 点 交周报 #${tagName} !重要`)
        await input.press('Enter')

        const row = page.locator('.task-item').filter({ hasText: '交周报' })
        await expect(row).toBeVisible()
        await expect(row.locator('.task-item__tag')).toContainText(`#${tagName}`)
        await expect(row.locator('.task-item__star--active')).toBeVisible()

        const tasks = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as TaskResponse[]
        const task = tasks.find((item) => item.title === '交周报')
        expect(task).toBeTruthy()
        expect(task!.importance).toBe(1)
        expect(task!.dueAt).toBeTruthy()
        expect(task!.tags.map((item) => item.name)).toContain(tagName)

        await input.fill('普通标题保持原样')
        await input.press('Enter')
        await expect(page.locator('.task-item')).toHaveCount(2)

        const tags = await (await page.request.get('/api/tags')).json() as Array<{ id: string, name: string }>
        tagId = tags.find((item) => item.name === tagName)?.id ?? ''
    } finally {
        const tasks = listId
            ? await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as TaskResponse[]
            : []
        for (const task of tasks) {
            await page.request.delete(`/api/tasks/${task.id}`)
        }
        if (tagId) {
            await page.request.delete(`/api/tags/${tagId}`)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
