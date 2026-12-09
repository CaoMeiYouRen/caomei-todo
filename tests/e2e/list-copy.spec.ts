import { expect, test } from '@playwright/test'

interface TaskItem {
    id: string
    title: string
    status: string
    steps: Array<{ title: string, done: boolean }>
    tags: Array<{ name: string }>
}

test('复制列表保留内容与结构并生成本地化副本名', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let sourceId = ''
    let copyId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 复制 ${suffix}` },
        })).json() as { id: string }
        sourceId = list.id
        const recurring = await (await page.request.post(`/api/lists/${sourceId}/tasks`, {
            data: {
                title: `重复 ${suffix}`,
                rrule: 'FREQ=DAILY',
                rruleDtstart: new Date().toISOString(),
                tz: 'UTC',
                importance: 1,
            },
        })).json() as TaskItem
        await page.request.post(`/api/tasks/${recurring.id}/steps`, { data: { title: '步骤甲' } })
        const tag = await (await page.request.post('/api/tags', { data: { name: `标签${suffix}` } })).json() as { id: string }
        await page.request.put(`/api/tasks/${recurring.id}/tags`, { data: { tagIds: [tag.id] } })
        const done = await (await page.request.post(`/api/lists/${sourceId}/tasks`, { data: { title: `已完成 ${suffix}` } })).json() as TaskItem
        await page.request.put(`/api/tasks/${done.id}`, { data: { status: 'done' } })
        await page.request.post(`/api/lists/${sourceId}/background`, {
            multipart: {
                file: {
                    name: 'background.png',
                    mimeType: 'image/png',
                    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'),
                },
            },
        })

        await page.goto(`/lists/${sourceId}`)
        await page.waitForLoadState('networkidle')
        await page.getByRole('button', { name: '复制列表' }).click()
        const dialog = page.getByRole('dialog')
        await expect(dialog).toBeVisible()
        await expect(dialog.getByLabel('副本名称')).toHaveValue(`E2E 复制 ${suffix} 副本`)
        await dialog.getByRole('button', { name: '复制', exact: true }).click()
        await page.waitForURL((url) => /^\/lists\/[^/]+$/.test(url.pathname) && url.pathname !== `/lists/${sourceId}`)
        copyId = new URL(page.url()).pathname.split('/').pop() ?? ''
        expect(copyId).toBeTruthy()

        const copied = await (await page.request.get(`/api/lists/${copyId}`)).json() as { name: string, backgroundKey: string, groupId: string | null }
        expect(copied.name).toBe(`E2E 复制 ${suffix} 副本`)
        expect(copied.backgroundKey).toContain('custom:')
        expect(copied.groupId).toBeNull()

        const tasks = await (await page.request.get(`/api/lists/${copyId}/tasks`)).json() as TaskItem[]
        expect(tasks.map((task) => task.title).sort()).toEqual([`已完成 ${suffix}`, `重复 ${suffix}`].sort())
        expect(tasks.every((task) => task.status === 'todo')).toBe(true)
        const recurringCopy = tasks.find((task) => task.title === `重复 ${suffix}`)
        expect(recurringCopy?.steps.map((step) => [step.title, step.done])).toEqual([['步骤甲', false]])
        expect(recurringCopy?.tags.map((item) => item.name)).toContain(`标签${suffix}`)

        // 自定义背景复制为新文件，原列表仍可读取。
        expect((await page.request.get(`/api/lists/${copyId}/background`)).status()).toBe(200)
        expect((await page.request.get(`/api/lists/${sourceId}/background`)).status()).toBe(200)
    } finally {
        if (copyId) {
            await page.request.delete(`/api/lists/${copyId}`)
        }
        if (sourceId) {
            await page.request.delete(`/api/lists/${sourceId}`)
        }
    }
})
