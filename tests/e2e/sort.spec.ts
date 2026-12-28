import { expect, test } from '@playwright/test'
import { gotoHydrated } from './hydration'

interface TaskItem {
    id: string
    title: string
}

test('列表排序模式与拖拽持久化', async ({ page }) => {
    if ((page.viewportSize()?.width ?? 0) < 1024) {
        test.skip()
        return
    }

    const suffix = Date.now().toString(36)
    const taskIds: string[] = []
    let listId = ''

    try {
        // 「顶部添加」默认开启会把新任务插到最前，手动排序断言按追加顺序书写，这里显式关闭。
        await page.request.put('/api/settings/preferences', { data: { addToTop: false } })
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 排序 ${suffix}` },
        })).json() as { id: string }
        listId = list.id

        for (const [title, importance] of [['任务 A', 0], ['任务 B', 1], ['任务 C', 0]] as const) {
            const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
                data: { title, importance },
            })).json() as TaskItem
            taskIds.push(task.id)
        }

        await gotoHydrated(page, `/lists/${listId}`)
        await expect(page.locator('.task-item__title')).toHaveText(['任务 A', '任务 B', '任务 C'])

        const sortSelect = page.locator('.list-toolbar__sort').filter({ hasText: '排序' }).getByRole('combobox')
        await sortSelect.click()
        await page.getByRole('option', { name: '重要' }).click()
        await expect(page.locator('.task-item__title')).toHaveText(['任务 B', '任务 A', '任务 C'])
        await expect(page.locator('.drag-handle')).toHaveCount(0)

        await sortSelect.click()
        await page.getByRole('option', { name: '手动' }).click()
        await expect(page.locator('.task-item__title')).toHaveText(['任务 A', '任务 B', '任务 C'])

        const handle = page.locator('.task-item').first().locator('.drag-handle')
        const target = page.locator('.task-item').nth(2)
        const handleBox = await handle.boundingBox()
        const targetBox = await target.boundingBox()
        expect(handleBox).not.toBeNull()
        expect(targetBox).not.toBeNull()
        if (handleBox && targetBox) {
            await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2)
            await page.mouse.down()
            await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, { steps: 12 })
            await page.mouse.up()
        }
        await expect(page.locator('.task-item__title')).toHaveText(['任务 B', '任务 C', '任务 A'])

        await page.reload()
        await expect(page.locator('.task-item__title')).toHaveText(['任务 B', '任务 C', '任务 A'])

        const tasks = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as TaskItem[]
        expect(tasks.map((task) => task.title)).toEqual(['任务 B', '任务 C', '任务 A'])
    } finally {
        for (const id of taskIds) {
            await page.request.delete(`/api/tasks/${id}`)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
