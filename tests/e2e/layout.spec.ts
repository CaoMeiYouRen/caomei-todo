import { expect, test } from '@playwright/test'

test('关键页面在 320-1440 无横向溢出', async ({ page }) => {
    if (test.info().project.name !== 'chromium') {
        test.skip()
        return
    }

    const suffix = Date.now().toString(36)
    let listId = ''
    let taskId = ''

    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 布局 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: {
                title: '这是一个非常长的任务标题，用来检查窄屏下是否会出现横向溢出，以及标题是否正确省略',
                dueAt: new Date().toISOString(),
            },
        })).json() as { id: string }
        taskId = task.id

        const paths = ['/', '/lists', `/lists/${listId}`, '/smart/important', '/smart/planned', '/search', '/settings', '/trash']
        for (const width of [320, 390, 768, 1024, 1440]) {
            await page.setViewportSize({ width, height: 900 })
            for (const path of paths) {
                await page.goto(path)
                await page.waitForTimeout(250)
                const overflow = await page.evaluate(() => {
                    const root = document.documentElement
                    return root.scrollWidth - root.clientWidth
                })
                expect(overflow, `${path} 在 ${width}px 横向溢出 ${overflow}px`).toBeLessThanOrEqual(1)
            }
        }
    } finally {
        if (taskId) {
            await page.request.delete(`/api/tasks/${taskId}`)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
