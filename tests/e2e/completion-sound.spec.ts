import { expect, test, type Page } from '@playwright/test'

interface TaskItem {
    id: string
    title: string
    status?: string
}

async function setPreferences(page: Page, patch: Record<string, unknown>): Promise<void> {
    const response = await page.request.put('/api/settings/preferences', { data: patch })
    expect(response.ok()).toBe(true)
}

async function resetPreferences(page: Page): Promise<void> {
    await setPreferences(page, {
        completionSound: true,
        addToTop: false,
        confirmDelete: true,
        shortcutsEnabled: true,
        weekStartsOn: 'monday',
        pinImportant: false,
    })
}

async function taskStatus(page: Page, listId: string, taskId: string): Promise<string | undefined> {
    const tasks = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as TaskItem[]
    return tasks.find((task) => task.id === taskId)?.status
}

async function chimeCount(page: Page): Promise<number> {
    return await page.evaluate(() => (window as unknown as { __chimeCount?: number }).__chimeCount ?? -1)
}

async function resetChimeCount(page: Page): Promise<void> {
    await page.evaluate(() => {
        (window as unknown as { __chimeCount: number }).__chimeCount = 0
    })
}

test('完成音按偏好播放，重复任务推进同样触发', async ({ page }) => {
    await page.addInitScript(() => {
        const target = window as unknown as { __chimeCount: number }
        target.__chimeCount = 0
        const Original = window.AudioContext
        class CountingAudioContext extends Original {
            override createOscillator(): OscillatorNode {
                target.__chimeCount += 1
                return super.createOscillator()
            }
        }
        window.AudioContext = CountingAudioContext as typeof AudioContext
    })

    await resetPreferences(page)
    const suffix = Date.now().toString(36)
    let listId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 完成音 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const create = async (data: Record<string, unknown>): Promise<TaskItem> => await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data,
        })).json() as TaskItem
        const normal = await create({ title: `普通 ${suffix}` })
        await create({
            title: `重复 ${suffix}`,
            rrule: 'FREQ=DAILY',
            rruleDtstart: new Date().toISOString(),
            tz: 'UTC',
        })
        const silent = await create({ title: `静音 ${suffix}` })
        const reduced = await create({ title: `减少动效 ${suffix}` })

        await page.goto(`/lists/${listId}`)
        await page.waitForLoadState('networkidle')
        await resetChimeCount(page)
        await page.locator('.task-item').filter({ hasText: `普通 ${suffix}` }).getByRole('button', { name: '完成任务' }).click()
        await expect.poll(() => chimeCount(page)).toBe(2)
        await expect.poll(() => taskStatus(page, listId, normal.id)).toBe('done')

        await resetChimeCount(page)
        await page.locator('.task-item').filter({ hasText: `重复 ${suffix}` }).getByRole('button', { name: '完成任务' }).click()
        await expect.poll(() => chimeCount(page)).toBe(2)

        // 关闭完成音后不再播放。
        await setPreferences(page, { completionSound: false })
        await page.goto(`/lists/${listId}`)
        await page.waitForLoadState('networkidle')
        await resetChimeCount(page)
        await page.locator('.task-item').filter({ hasText: `静音 ${suffix}` }).getByRole('button', { name: '完成任务' }).click()
        await page.waitForTimeout(500)
        expect(await chimeCount(page)).toBe(0)
        await expect.poll(() => taskStatus(page, listId, silent.id)).toBe('done')

        // 减少动效时不播放。
        await setPreferences(page, { completionSound: true })
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.goto(`/lists/${listId}`)
        await page.waitForLoadState('networkidle')
        await resetChimeCount(page)
        await page.locator('.task-item').filter({ hasText: `减少动效 ${suffix}` }).getByRole('button', { name: '完成任务' }).click()
        await page.waitForTimeout(500)
        expect(await chimeCount(page)).toBe(0)
        await expect.poll(() => taskStatus(page, listId, reduced.id)).toBe('done')
    } finally {
        await resetPreferences(page)
        if (listId) {
            const tasks = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as TaskItem[]
            for (const task of tasks) {
                await page.request.delete(`/api/tasks/${task.id}`)
            }
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
