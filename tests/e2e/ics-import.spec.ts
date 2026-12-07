import { expect, test } from '@playwright/test'

test('ICS 预览、导入与 UID 冲突', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let listId = ''
    let taskId = ''

    const ics = (title: string): string => [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'BEGIN:VTODO',
        `UID:${suffix}@example.com`,
        `SUMMARY:${title}`,
        'DUE;VALUE=DATE:20261220',
        'CATEGORIES:导入验证',
        'END:VTODO',
        'END:VCALENDAR',
    ].join('\r\n')

    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E ICS ${suffix}` },
        })).json() as { id: string }
        listId = list.id

        const preview = await (await page.request.post('/api/import/ics/preview', {
            data: { text: ics(`ICS 任务 ${suffix}`), tz: 'Asia/Shanghai' },
        })).json() as { tasks: Array<{ title: string, conflictTaskId: string | null }>, conflicts: number }
        expect(preview.conflicts).toBe(0)
        expect(preview.tasks[0]?.title).toBe(`ICS 任务 ${suffix}`)

        const imported = await (await page.request.post('/api/import/ics', {
            data: { text: ics(`ICS 任务 ${suffix}`), tz: 'Asia/Shanghai', listId, strategy: 'update' },
        })).json() as { created: number, updated: number, skipped: number }
        expect(imported).toMatchObject({ created: 1, updated: 0, skipped: 0 })

        const tasks = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as Array<{ id: string, title: string }>
        expect(tasks).toHaveLength(1)
        expect(tasks[0]?.title).toBe(`ICS 任务 ${suffix}`)
        taskId = tasks[0]?.id ?? ''

        const conflict = await (await page.request.post('/api/import/ics/preview', {
            data: { text: ics(`ICS 任务 ${suffix}`), tz: 'Asia/Shanghai' },
        })).json() as { conflicts: number, tasks: Array<{ conflictTaskId: string | null }> }
        expect(conflict.conflicts).toBe(1)
        expect(conflict.tasks[0]?.conflictTaskId).toBe(taskId)

        const skipped = await (await page.request.post('/api/import/ics', {
            data: { text: ics(`ICS 任务 ${suffix}`), tz: 'Asia/Shanghai', listId, strategy: 'skip' },
        })).json() as { skipped: number, created: number }
        expect(skipped).toMatchObject({ skipped: 1, created: 0 })
        expect(await (await page.request.get(`/api/lists/${listId}/tasks`)).json()).toHaveLength(1)
    } finally {
        if (taskId) {
            await page.request.delete(`/api/tasks/${taskId}`)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
