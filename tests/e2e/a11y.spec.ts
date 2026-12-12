import { expect, test } from '@playwright/test'
import { waitForHydration } from './hydration'

test('键盘主路径与减少动效', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let listId = ''
    const taskIds: string[] = []
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E A11Y ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const create = async (title: string): Promise<void> => {
            const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
                data: { title },
            })).json() as { id: string }
            taskIds.push(task.id)
        }
        await create(`键盘完成 ${suffix}`)
        await create(`键盘详情 ${suffix}`)

        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto(`/lists/${listId}`)
        await waitForHydration(page)

        const input = page.getByLabel('新任务标题')
        await input.focus()
        await input.pressSequentially(`键盘新建 ${suffix}`)
        await input.press('Enter')
        await expect(page.locator('.task-item').filter({ hasText: `键盘新建 ${suffix}` })).toBeVisible()

        const completeRow = page.locator('.task-item').filter({ hasText: `键盘完成 ${suffix}` })
        await completeRow.getByRole('button', { name: '完成任务' }).focus()
        await page.keyboard.press('Enter')
        await expect(page.locator('.completed-toggle')).toBeVisible()

        const detailRow = page.locator('.task-item').filter({ hasText: `键盘详情 ${suffix}` })
        await detailRow.getByRole('button', { name: `键盘详情 ${suffix}` }).focus()
        await page.keyboard.press('Enter')
        await expect(page.locator('.task-detail')).toBeVisible()

        await page.getByRole('button', { name: '删除任务' }).focus()
        await page.keyboard.press('Enter')
        const dialog = page.getByRole('dialog')
        await expect(dialog).toBeVisible()
        await dialog.getByRole('button', { name: '删除', exact: true }).focus()
        await page.keyboard.press('Enter')
        await expect(dialog).toBeHidden()

        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.goto(`/lists/${listId}`)
        const duration = await page.locator('.task-item__check-dot').first().evaluate((element) => Number.parseFloat(getComputedStyle(element).transitionDuration))
        expect(duration).toBeLessThanOrEqual(0.02)
    } finally {
        const deleteIds = [...taskIds]
        if (listId) {
            const tasks = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as Array<{ id: string }>
            for (const task of tasks) {
                if (!deleteIds.includes(task.id)) {
                    deleteIds.push(task.id)
                }
            }
        }
        for (const id of deleteIds) {
            await page.request.delete(`/api/tasks/${id}`).catch(() => undefined)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})

test('200% 缩放等效宽度无横向滚动', async ({ page }) => {
    for (const path of ['/', '/lists', '/calendar', '/settings']) {
        await page.setViewportSize({ width: 720, height: 900 })
        await page.goto(path)
        await page.locator('main').waitFor()
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
        expect(overflow, path).toBe(false)
    }
})
