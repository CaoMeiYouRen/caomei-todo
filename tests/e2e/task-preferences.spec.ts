import { expect, test, type Page } from '@playwright/test'
import { gotoHydrated, waitForHydration } from './hydration'

interface TaskItem {
    id: string
    title: string
}

async function setPreferences(page: Page, patch: Record<string, unknown>): Promise<void> {
    const response = await page.request.put('/api/settings/preferences', { data: patch })
    expect(response.ok()).toBe(true)
}

async function resetPreferences(page: Page): Promise<void> {
    await setPreferences(page, {
        addToTop: false,
        pinImportant: false,
        confirmDelete: true,
        completionSound: false,
        shortcutsEnabled: true,
        weekStartsOn: 'monday',
    })
}

test.describe('星标置顶', () => {
    test('manual / due / created 三种排序下星标置顶与恢复', async ({ page }) => {
        const suffix = Date.now().toString(36)
        let listId = ''
        try {
            await resetPreferences(page)
            const list = await (await page.request.post('/api/lists', {
                data: { name: `E2E 置顶 ${suffix}` },
            })).json() as { id: string }
            listId = list.id

            const create = async (title: string, importance: number): Promise<TaskItem> => await (await page.request.post(`/api/lists/${listId}/tasks`, {
                data: { title, importance },
            })).json() as TaskItem
            const a = await create(`A ${suffix}`, 0)
            const b = await create(`B ${suffix}`, 1)
            const c = await create(`C ${suffix}`, 0)

            await page.goto(`/lists/${listId}`)
            await expect(page.locator('.task-item__title')).toHaveText([`A ${suffix}`, `B ${suffix}`, `C ${suffix}`])

            await setPreferences(page, { pinImportant: true })
            await page.reload()
            await expect(page.locator('.task-item__title')).toHaveText([`B ${suffix}`, `A ${suffix}`, `C ${suffix}`])

            await setPreferences(page, { pinImportant: false })
            await page.reload()
            await expect(page.locator('.task-item__title')).toHaveText([`A ${suffix}`, `B ${suffix}`, `C ${suffix}`])

            // due：A 昨天、B 今天、C 明天；置顶后重要的 B 排到最前。
            const day = 24 * 60 * 60 * 1000
            await page.request.put(`/api/tasks/${a.id}`, { data: { dueAt: new Date(Date.now() - day).toISOString() } })
            await page.request.put(`/api/tasks/${b.id}`, { data: { dueAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() } })
            await page.request.put(`/api/tasks/${c.id}`, { data: { dueAt: new Date(Date.now() + day).toISOString() } })
            await page.request.put(`/api/lists/${listId}`, { data: { sortMode: 'due' } })

            await page.reload()
            await expect(page.locator('.task-item__title')).toHaveText([`A ${suffix}`, `B ${suffix}`, `C ${suffix}`])
            await setPreferences(page, { pinImportant: true })
            await page.reload()
            await expect(page.locator('.task-item__title')).toHaveText([`B ${suffix}`, `A ${suffix}`, `C ${suffix}`])
            await setPreferences(page, { pinImportant: false })
            await page.reload()
            await expect(page.locator('.task-item__title')).toHaveText([`A ${suffix}`, `B ${suffix}`, `C ${suffix}`])

            // created：C 最新在最前；置顶后 B 排到最前，其余保持创建倒序。
            await page.request.put(`/api/lists/${listId}`, { data: { sortMode: 'created' } })
            await setPreferences(page, { pinImportant: false })
            await page.reload()
            await expect(page.locator('.task-item__title')).toHaveText([`C ${suffix}`, `B ${suffix}`, `A ${suffix}`])
            await setPreferences(page, { pinImportant: true })
            await page.reload()
            await expect(page.locator('.task-item__title')).toHaveText([`B ${suffix}`, `C ${suffix}`, `A ${suffix}`])

            await expect(page.locator('.task-item')).toHaveCount(3)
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
})

test('manual 排序下多星标保持手动顺序', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let listId = ''
    try {
        await resetPreferences(page)
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 多星标 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        for (const [title, importance] of [[`甲 ${suffix}`, 1], [`乙 ${suffix}`, 0], [`丙 ${suffix}`, 1]] as const) {
            await page.request.post(`/api/lists/${listId}/tasks`, { data: { title, importance } })
        }

        await page.goto(`/lists/${listId}`)
        await expect(page.locator('.task-item__title')).toHaveText([`甲 ${suffix}`, `乙 ${suffix}`, `丙 ${suffix}`])
        await setPreferences(page, { pinImportant: true })
        await page.reload()
        await expect(page.locator('.task-item__title')).toHaveText([`甲 ${suffix}`, `丙 ${suffix}`, `乙 ${suffix}`])
        await setPreferences(page, { pinImportant: false })
        await page.reload()
        await expect(page.locator('.task-item__title')).toHaveText([`甲 ${suffix}`, `乙 ${suffix}`, `丙 ${suffix}`])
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

test('独立详情页直载遵循删除确认偏好', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let listId = ''
    try {
        await resetPreferences(page)
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 独立详情 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: { title: `直载详情 ${suffix}` },
        })).json() as TaskItem

        await setPreferences(page, { confirmDelete: false })
        await gotoHydrated(page, `/tasks/${task.id}`)
        await expect(page.locator('.task-detail')).toBeVisible()
        await page.getByRole('button', { name: '删除任务' }).click()
        await expect(page.getByRole('dialog')).toHaveCount(0)
        await expect(page).toHaveURL(/\/lists/)

        const trash = await (await page.request.get('/api/trash', { params: { limit: 100 } })).json() as {
            tasks: Array<{ id: string, title: string }>
        }
        expect(trash.tasks.some((item) => item.title === `直载详情 ${suffix}`)).toBe(true)
    } finally {
        await resetPreferences(page)
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})

test.describe('删除确认', () => {
    test('关闭确认后详情与列表直接删除，开启时弹窗', async ({ page }) => {
        if ((page.viewportSize()?.width ?? 0) < 1024) {
            test.skip()
            return
        }
        const suffix = Date.now().toString(36)
        let listId = ''
        try {
            await resetPreferences(page)
            const list = await (await page.request.post('/api/lists', {
                data: { name: `E2E 删除确认 ${suffix}` },
            })).json() as { id: string }
            listId = list.id
            const create = async (title: string): Promise<TaskItem> => await (await page.request.post(`/api/lists/${listId}/tasks`, {
                data: { title },
            })).json() as TaskItem

            await create(`详情直删 ${suffix}`)
            await setPreferences(page, { confirmDelete: false })
            await page.goto(`/lists/${listId}`)
            const row = page.locator('.task-item').filter({ hasText: `详情直删 ${suffix}` }).getByRole('button', { name: `详情直删 ${suffix}` })
            await expect(row).toBeVisible({ timeout: 15_000 })
            // 首屏可能还没 hydrate，点击会空转：以 URL 出现 ?task= 为准重试。
            await expect.poll(async () => {
                if (!page.url().includes('?task=')) {
                    await row.click().catch(() => undefined)
                }
                return page.url().includes('?task=')
            }, { timeout: 15_000 }).toBe(true)
            await expect(page.locator('.task-detail')).toBeVisible({ timeout: 15_000 })
            await page.getByRole('button', { name: '删除任务' }).click()
            await expect(page.getByRole('dialog')).toHaveCount(0)
            await expect(page.locator('.task-item').filter({ hasText: `详情直删 ${suffix}` })).toHaveCount(0)

            // 直删进回收站且可恢复。
            const trash = await (await page.request.get('/api/trash', { params: { limit: 100 } })).json() as {
                tasks: Array<{ id: string, title: string }>
            }
            const trashed = trash.tasks.find((task) => task.title === `详情直删 ${suffix}`)
            expect(trashed).toBeTruthy()
            if (trashed) {
                await page.request.post(`/api/tasks/${trashed.id}/restore`)
                const restored = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as TaskItem[]
                expect(restored.some((task) => task.title === `详情直删 ${suffix}`)).toBe(true)
            }

            const kept = await create(`详情确认 ${suffix}`)
            await setPreferences(page, { confirmDelete: true })
            await page.reload()
            const confirmRow = page.locator('.task-item').filter({ hasText: `详情确认 ${suffix}` }).getByRole('button', { name: `详情确认 ${suffix}` })
            await expect(confirmRow).toBeVisible({ timeout: 15_000 })
            await expect.poll(async () => {
                if (!page.url().includes('?task=')) {
                    await confirmRow.click().catch(() => undefined)
                }
                return page.url().includes('?task=')
            }, { timeout: 15_000 }).toBe(true)
            await page.getByRole('button', { name: '删除任务' }).click()
            await expect(page.getByRole('dialog')).toBeVisible()
            await page.getByRole('dialog').getByRole('button', { name: '取消' }).click()
            await expect(page.locator('.task-item').filter({ hasText: `详情确认 ${suffix}` })).toHaveCount(1)
            expect(kept.id).toBeTruthy()

            // 列表批量删除入口：关闭确认后不再弹窗。
            const batchA = await create(`批量一 ${suffix}`)
            const batchB = await create(`批量二 ${suffix}`)
            await setPreferences(page, { confirmDelete: false })
            await page.reload()
            await waitForHydration(page)
            await page.getByRole('button', { name: '选择' }).click()
            await page.locator('.task-item').filter({ hasText: `批量一 ${suffix}` }).getByRole('button', { name: '选择任务' }).click()
            await page.locator('.batch-bar').getByRole('button', { name: '删除' }).click()
            await expect(page.getByRole('dialog')).toHaveCount(0)
            await expect(page.locator('.task-item').filter({ hasText: `批量一 ${suffix}` })).toHaveCount(0)

            await setPreferences(page, { confirmDelete: true })
            expect(batchA.id).toBeTruthy()
            expect(batchB.id).toBeTruthy()
            expect(kept.id).toBeTruthy()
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
})
