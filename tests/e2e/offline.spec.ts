import { expect, test } from '@playwright/test'

test('离线打开、离线新增与完成自动同步', async ({ page, context }) => {
    if (test.info().project.name !== 'chromium') {
        test.skip()
        return
    }

    const suffix = Date.now().toString(36)
    let listId = ''

    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 离线 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        await page.request.post(`/api/lists/${listId}/tasks`, { data: { title: '在线任务 A' } })

        await page.goto(`/lists/${listId}`)
        await page.waitForTimeout(500)
        await page.evaluate(async () => {
            await navigator.serviceWorker.ready
        })
        await page.reload({ waitUntil: 'networkidle' })
        await page.waitForTimeout(4000)

        await context.setOffline(true)
        await page.reload({ waitUntil: 'domcontentloaded' })
        await expect(page.getByLabel('邮箱')).toHaveCount(0)
        await expect(page.locator('.task-item').filter({ hasText: '在线任务 A' })).toBeVisible()

        const input = page.getByLabel('快捷添加任务标题')
        await input.fill('离线任务 B')
        await input.press('Enter')
        await expect(page.locator('.task-item').filter({ hasText: '离线任务 B' })).toBeVisible()

        await page.locator('.task-item').filter({ hasText: '在线任务 A' }).locator('.task-item__check').click()
        await expect(page.locator('.completed-toggle')).toContainText('已完成 1')

        await context.setOffline(false)
        await page.waitForTimeout(8000)

        const tasks = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as Array<{ id: string, title: string, status: string }>
        expect(tasks.filter((task) => task.title === '离线任务 B')).toHaveLength(1)
        expect(tasks.find((task) => task.title === '在线任务 A')?.status).toBe('done')

        for (const task of tasks) {
            await page.request.delete(`/api/tasks/${task.id}`)
        }
    } finally {
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
