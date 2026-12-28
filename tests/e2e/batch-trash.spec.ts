import { expect, test } from '@playwright/test'
import { gotoHydrated } from './hydration'

test('批量完成、删除、恢复与移动', async ({ page }) => {
    if ((page.viewportSize()?.width ?? 0) < 1024) {
        test.skip()
        return
    }

    const suffix = Date.now().toString(36)
    const taskIds: string[] = []
    let listAId = ''
    let listBId = ''

    try {
        const listA = await (await page.request.post('/api/lists', {
            data: { name: `E2E 批量 A ${suffix}` },
        })).json() as { id: string }
        listAId = listA.id
        const listB = await (await page.request.post('/api/lists', {
            data: { name: `E2E 批量 B ${suffix}` },
        })).json() as { id: string }
        listBId = listB.id

        for (const title of ['批量任务 1', '批量任务 2']) {
            const task = await (await page.request.post(`/api/lists/${listAId}/tasks`, {
                data: { title },
            })).json() as { id: string }
            taskIds.push(task.id)
        }

        await gotoHydrated(page, `/lists/${listAId}`)
        await page.getByRole('button', { name: '选择' }).click()
        await expect(page.locator('.batch-bar')).toBeVisible()
        await page.locator('.task-item').first().locator('.task-item__select').click()
        await page.locator('.task-item').nth(1).locator('.task-item__select').click()
        await page.locator('.batch-bar').getByRole('button', { name: '完成' }).click()
        await expect(page.locator('.completed-toggle')).toContainText('已完成 2')

        await page.locator('.completed-toggle').click()
        await page.getByRole('button', { name: '选择' }).click()
        await page.locator('.batch-bar').getByRole('button', { name: '全选' }).click()
        await page.locator('.batch-bar').getByRole('button', { name: '删除' }).click()
        await page.locator('.batch-dialog__actions').getByRole('button', { name: '删除' }).click()
        await expect(page.locator('.task-item')).toHaveCount(0)

        await page.locator('.main-nav__link').filter({ hasText: '回收站' }).click()
        await page.waitForURL(/\/trash/)
        const trashRow = page.locator('.trash-item')
            .filter({ hasText: '批量任务 1' })
            .filter({ hasText: `E2E 批量 A ${suffix}` })
        await expect(trashRow).toBeVisible()
        await trashRow.getByRole('button', { name: '恢复' }).click()
        await page.waitForTimeout(500)

        const moved = await (await page.request.post(`/api/lists/${listAId}/tasks`, {
            data: { title: '待移动任务' },
        })).json() as { id: string }
        taskIds.push(moved.id)
        await gotoHydrated(page, `/lists/${listAId}`)
        await page.getByRole('button', { name: '选择' }).click()
        await page.locator('.task-item').filter({ hasText: '待移动任务' }).locator('.task-item__select').click()
        await page.locator('.batch-bar').getByRole('button', { name: '移动' }).click()
        await expect(page.getByText('移动后会清除这些任务的人类指派；AI 指派保留。')).toBeVisible()
        await page.getByRole('dialog').getByRole('combobox').click()
        await page.getByRole('option', { name: `E2E 批量 B ${suffix}` }).click()
        await page.locator('.batch-dialog__actions').getByRole('button', { name: '移动' }).click()
        await expect(page.locator('.task-item').filter({ hasText: '待移动任务' })).toHaveCount(0)

        const targetTasks = await (await page.request.get(`/api/lists/${listBId}/tasks`)).json() as Array<{ title: string }>
        expect(targetTasks.map((task) => task.title)).toContain('待移动任务')
    } finally {
        for (const id of taskIds) {
            await page.request.delete(`/api/tasks/${id}`)
        }
        if (listAId) {
            await page.request.delete(`/api/lists/${listAId}`)
        }
        if (listBId) {
            await page.request.delete(`/api/lists/${listBId}`)
        }
    }
})
