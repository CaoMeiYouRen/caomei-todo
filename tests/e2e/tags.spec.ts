import { expect, test } from '@playwright/test'
import { gotoHydrated } from './hydration'

test('任务标签添加、筛选与移除', async ({ page }) => {
    if ((page.viewportSize()?.width ?? 0) < 1024) {
        test.skip()
        return
    }

    const suffix = Date.now().toString(36)
    const tagName = `E2E标签${suffix}`
    let listId = ''
    let tagId = ''
    const taskIds: string[] = []

    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 标签 ${suffix}` },
        })).json() as { id: string }
        listId = list.id

        for (const title of ['带标签任务', '普通任务']) {
            const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
                data: { title },
            })).json() as { id: string }
            taskIds.push(task.id)
        }

        await gotoHydrated(page, `/lists/${listId}`)
        await page.locator('.task-item__main').filter({ hasText: '带标签任务' }).click()
        await expect(page.locator('.task-detail')).toBeVisible()

        await page.getByLabel('新标签').fill(tagName)
        await page.getByLabel('新标签').press('Enter')
        await expect(page.locator('.tag-chip').filter({ hasText: tagName })).toBeVisible()

        const tags = await (await page.request.get('/api/tags')).json() as Array<{ id: string, name: string }>
        const tag = tags.find((item) => item.name === tagName)
        expect(tag).toBeTruthy()
        tagId = tag!.id
        const detail = await (await page.request.get(`/api/tasks/${taskIds[0]}`)).json() as { tags: Array<{ name: string }> }
        expect(detail.tags.map((item) => item.name)).toContain(tagName)

        await page.getByLabel('关闭详情').click()
        await page.locator('.list-toolbar__sort').filter({ hasText: '标签' }).getByRole('combobox').click()
        await page.getByRole('option', { name: tagName }).click()
        await expect(page.locator('.task-item')).toHaveCount(1)
        await expect(page.locator('.task-item')).toContainText('带标签任务')

        await page.locator('.task-item__main').click()
        await page.getByRole('button', { name: `移除标签 ${tagName}` }).click()
        await expect(page.locator('.tag-chip').filter({ hasText: tagName })).toHaveCount(0)
    } finally {
        for (const id of taskIds) {
            await page.request.delete(`/api/tasks/${id}`)
        }
        if (tagId) {
            await page.request.delete(`/api/tags/${tagId}`)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
