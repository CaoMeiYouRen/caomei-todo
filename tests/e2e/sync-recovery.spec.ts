import { expect, test, type Page } from '@playwright/test'
import { gotoHydrated } from './hydration'

interface TaskItem {
    id: string
    title: string
    status: string
    version: number
}

async function writeOfflineStore(page: Page, store: 'meta' | 'outbox', value: Record<string, unknown>): Promise<void> {
    await page.evaluate(async ({ store: targetStore, value: targetValue }) => {
        await new Promise<void>((resolve, reject) => {
            const open = indexedDB.open('caomei-todo')
            open.onerror = () => reject(open.error)
            open.onsuccess = () => {
                const db = open.result
                const tx = db.transaction(targetStore, 'readwrite')
                tx.objectStore(targetStore).put(targetValue)
                tx.oncomplete = () => {
                    db.close()
                    resolve()
                }
                tx.onerror = () => reject(tx.error)
            }
        })
    }, { store, value })
}

async function readMetaValue(page: Page, key: string): Promise<unknown> {
    return await page.evaluate(async (targetKey) => await new Promise<unknown>((resolve, reject) => {
        const open = indexedDB.open('caomei-todo')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
            const db = open.result
            const tx = db.transaction('meta', 'readonly')
            const request = tx.objectStore('meta').get(targetKey)
            request.onsuccess = () => {
                const value = request.result?.value
                db.close()
                resolve(value)
            }
            request.onerror = () => {
                db.close()
                reject(request.error)
            }
        }
    }), key)
}

test('SSE 断线自动回退轮询、重连实时可见；cursor 410 自动 snapshot 恢复', async ({ page }) => {
    if (test.info().project.name !== 'chromium') {
        test.skip()
        return
    }
    test.setTimeout(90_000)
    const suffix = Date.now().toString(36)
    let listId = ''
    let failSse = true
    const syncLogs: string[] = []

    try {
        page.on('console', (message) => {
            if (message.text().includes('[sync]')) {
                syncLogs.push(message.text())
            }
        })
        await page.route('**/api/sync/stream*', async (route) => {
            if (failSse) {
                await route.fulfill({ status: 503, body: 'unavailable' })
            } else {
                await route.continue()
            }
        })
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 恢复 ${suffix}` },
        })).json() as { id: string }
        listId = list.id

        await page.setViewportSize({ width: 1440, height: 900 })
        await gotoHydrated(page, `/lists/${listId}`)
        await expect(page.locator('.sync-status').first()).toHaveAttribute('data-sse', 'disconnected')

        // SSE 不可用时，3 秒轮询补拉远端 API 变更。
        const polledTitle = `轮询补拉 ${suffix}`
        await page.request.post(`/api/lists/${listId}/tasks`, { data: { title: polledTitle } })
        await expect(page.locator('.task-item').filter({ hasText: polledTitle })).toBeVisible({ timeout: 9000 })

        // SSE 重连后，远端变更 <3 秒可见。
        failSse = false
        await expect(page.locator('.sync-status').first()).toHaveAttribute('data-sse', 'connected', { timeout: 20_000 })
        const liveTitle = `重连实时 ${suffix}`
        const liveStarted = Date.now()
        await page.request.post(`/api/lists/${listId}/tasks`, { data: { title: liveTitle } })
        await expect(page.locator('.task-item').filter({ hasText: liveTitle })).toBeVisible({ timeout: 3000 })
        expect(Date.now() - liveStarted).toBeLessThan(3000)

        // cursor 410：伪造过期 cursor 后触发同步，客户端应全量 snapshot 并刷新页面。
        await writeOfflineStore(page, 'meta', { key: 'cursor', value: 999_999_999 })
        const snapshotTitle = `游标快照 ${suffix}`
        await page.request.post(`/api/lists/${listId}/tasks`, { data: { title: snapshotTitle } })
        await page.evaluate(() => window.dispatchEvent(new Event('online')))
        await expect(page.locator('.task-item').filter({ hasText: snapshotTitle })).toBeVisible({ timeout: 10_000 })
        await expect.poll(async () => await readMetaValue(page, 'cursor')).not.toBe(999_999_999)
        expect(syncLogs.some((line) => line.includes('cursor_410'))).toBe(true)
    } finally {
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})

test('outbox 超过 24 小时进入待处理面板，重试后不丢本地改动', async ({ context, page }) => {
    if (test.info().project.name !== 'chromium') {
        test.skip()
        return
    }
    test.setTimeout(90_000)
    const suffix = Date.now().toString(36)
    let listId = ''

    try {
        await page.request.put('/api/settings/preferences', { data: { addToTop: false, confirmDelete: false } })
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 待处理 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: { title: `原始标题 ${suffix}` },
        })).json() as TaskItem

        await page.goto(`/lists/${listId}`)
        await expect(page.locator('.task-item').filter({ hasText: task.title })).toBeVisible()
        await page.evaluate(async () => {
            await navigator.serviceWorker.ready
        })
        await page.reload({ waitUntil: 'networkidle' })
        await page.waitForTimeout(500)

        const changedTitle = `旧改动恢复 ${suffix}`
        await writeOfflineStore(page, 'outbox', {
            opId: `stale-${suffix}`,
            entity: 'task',
            action: 'update',
            entityId: task.id,
            baseVersion: task.version,
            payload: { title: changedTitle },
            listId,
            createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
            attempts: 2,
            lastError: '网络错误',
        })

        await context.setOffline(true)
        await page.reload({ waitUntil: 'domcontentloaded' })
        await expect(page.locator('[data-sync-stale-outbox]')).toBeVisible({ timeout: 15_000 })
        await page.locator('[data-sync-stale-outbox]').getByRole('button', { name: '查看' }).click()
        const dialog = page.getByRole('dialog').filter({ hasText: '待处理同步' })
        await expect(dialog).toBeVisible()
        await expect(dialog).toContainText('修改')
        await expect(dialog).toContainText('最近错误：网络错误')

        await context.setOffline(false)
        await dialog.getByRole('button', { name: '立即重试' }).click()
        await expect(page.locator('[data-sync-stale-outbox]')).toHaveCount(0, { timeout: 15_000 })
        await expect.poll(async () => {
            const response = await page.request.get(`/api/tasks/${task.id}`)
            return (await response.json() as TaskItem).title
        }, { timeout: 10_000 }).toBe(changedTitle)
        await expect(page.locator('.task-item').filter({ hasText: changedTitle })).toBeVisible({ timeout: 10_000 })
    } finally {
        await context.setOffline(false)
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})

test('冲突箱保留本地与服务器版本，重试本地后不丢改动', async ({ page }) => {
    if (test.info().project.name !== 'chromium') {
        test.skip()
        return
    }
    test.setTimeout(60_000)
    const suffix = Date.now().toString(36)
    let listId = ''

    try {
        await page.request.put('/api/settings/preferences', { data: { addToTop: false, confirmDelete: false } })
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 冲突箱 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: { title: `服务端原始 ${suffix}` },
        })).json() as TaskItem

        await page.goto(`/lists/${listId}`)
        await expect(page.locator('.task-item').filter({ hasText: task.title })).toBeVisible()
        await expect(page.locator('.sync-status').first()).toHaveAttribute('data-sse', 'connected', { timeout: 15_000 })

        const localTitle = `冲突本地 ${suffix}`
        await writeOfflineStore(page, 'outbox', {
            opId: `conflict-${suffix}`,
            entity: 'task',
            action: 'update',
            entityId: task.id,
            baseVersion: 999,
            payload: { title: localTitle },
            listId,
            createdAt: new Date().toISOString(),
        })
        await page.evaluate(() => window.dispatchEvent(new Event('online')))

        const conflictBanner = page.locator('.offline-banner--conflict').filter({ hasText: '版本冲突' })
        await expect(conflictBanner).toBeVisible({ timeout: 10_000 })
        await conflictBanner.getByRole('button', { name: '查看' }).click()
        const dialog = page.getByRole('dialog').filter({ hasText: '冲突箱' })
        await expect(dialog).toBeVisible()
        await expect(dialog).toContainText(`本地改动：${localTitle}`)
        await expect(dialog).toContainText(`服务端版本：${task.title}`)

        await dialog.getByRole('button', { name: '重试本地' }).click()
        await expect.poll(async () => {
            const response = await page.request.get(`/api/tasks/${task.id}`)
            return (await response.json() as TaskItem).title
        }, { timeout: 10_000 }).toBe(localTitle)
        await expect(page.locator('.offline-banner--conflict').filter({ hasText: '版本冲突' })).toHaveCount(0)
    } finally {
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
