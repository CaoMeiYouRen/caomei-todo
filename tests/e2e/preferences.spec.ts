import { expect, test, type Page } from '@playwright/test'
import { gotoHydrated, waitForHydration } from './hydration'

interface CreatedTask {
    id: string
    title: string
}

async function resetPreferences(page: Page): Promise<void> {
    await page.request.put('/api/settings/preferences', {
        data: { addToTop: true, pinImportant: false, completionSound: false, confirmDelete: true, shortcutsEnabled: true, weekStartsOn: 'monday' },
    })
}

test.describe('常规偏好', () => {
    test('设置页读写后刷新保持', async ({ page }) => {
        await resetPreferences(page)
        try {
            await gotoHydrated(page, '/settings')
            const addToTop = page.getByRole('switch', { name: '新任务添加到顶部' })
            await expect(addToTop).toHaveAttribute('aria-checked', 'true')
            await Promise.all([
                page.waitForResponse((response) => response.url().includes('/api/settings/preferences') && response.request().method() === 'PUT'),
                addToTop.click(),
            ])
            await expect(addToTop).toHaveAttribute('aria-checked', 'false')

            await page.getByLabel('每周开始于').click()
            await Promise.all([
                page.waitForResponse((response) => response.url().includes('/api/settings/preferences') && response.request().method() === 'PUT'),
                page.locator('[role="listbox"]:visible').getByRole('option', { name: '周日' }).click(),
            ])

            await page.reload()
            await expect(page.getByRole('switch', { name: '新任务添加到顶部' })).toHaveAttribute('aria-checked', 'false')
            await expect(page.getByLabel('每周开始于')).toContainText('周日')

            const settings = await (await page.request.get('/api/settings/preferences')).json() as {
                settings: { addToTop: boolean, weekStartsOn: string }
            }
            expect(settings.settings.addToTop).toBe(false)
            expect(settings.settings.weekStartsOn).toBe('sunday')
        } finally {
            await resetPreferences(page)
        }
    })

    test('新浏览器登录后偏好保持', async ({ browser }) => {
        // 显式清空会话，模拟新设备首次登录。
        const context = await browser.newContext({ storageState: { cookies: [], origins: [] } })
        const page = await context.newPage()
        try {
            await gotoHydrated(page, '/settings')
            await page.getByLabel('邮箱').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
            await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
            await page.getByRole('button', { name: '登录' }).click()
            await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 })

            // 等待客户端水合，避免点击落在 SSR 静态节点上。
            await page.waitForLoadState('networkidle')
            await page.waitForTimeout(500)
            const addToTop = page.getByRole('switch', { name: '新任务添加到顶部' })
            await expect(addToTop).toHaveAttribute('aria-checked', 'true')
            await addToTop.click()
            await expect(addToTop).toHaveAttribute('aria-checked', 'false')
            await expect.poll(async () => {
                const response = await page.request.get('/api/settings/preferences')
                const body = await response.json() as { settings: { addToTop: boolean } }
                return body.settings.addToTop
            }, { timeout: 10_000 }).toBe(false)

            // 新上下文等价于新设备：重新登录后仍从服务端读到同一偏好。
            await page.reload()
            await expect(page.getByRole('switch', { name: '新任务添加到顶部' })).toHaveAttribute('aria-checked', 'false')
        } finally {
            // 后续用例都会先重置偏好；这里只关闭独立上下文。
            await context.close()
        }
    })

    test('未知偏好键返回 400', async ({ page }) => {
        const response = await page.request.put('/api/settings/preferences', {
            data: { unknownSetting: true },
        })
        expect(response.status()).toBe(400)
    })

    test('非手动排序按服务端顺序刷新', async ({ page }) => {
        const suffix = Date.now().toString(36)
        let listId = ''
        try {
            await resetPreferences(page)
            await page.request.put('/api/settings/preferences', { data: { addToTop: false } })
            const list = await (await page.request.post('/api/lists', {
                data: { name: `E2E 排序偏好 ${suffix}` },
            })).json() as { id: string }
            listId = list.id
            await page.request.put(`/api/lists/${listId}`, { data: { sortMode: 'created' } })
            const older = await (await page.request.post(`/api/lists/${listId}/tasks`, {
                data: { title: `旧任务 ${suffix}` },
            })).json() as CreatedTask
            expect(older.id).toBeTruthy()

            await gotoHydrated(page, `/lists/${listId}`)
            const input = page.getByLabel('快捷添加任务标题')
            await input.fill(`新任务 ${suffix}`)
            await input.press('Enter')
            await expect(page.locator('.task-item__title').first()).toHaveText(`新任务 ${suffix}`)

            await page.reload()
            await expect(page.locator('.task-item__title').first()).toHaveText(`新任务 ${suffix}`)
        } finally {
            await resetPreferences(page)
            if (listId) {
                const tasks = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as CreatedTask[]
                for (const task of tasks) {
                    await page.request.delete(`/api/tasks/${task.id}`)
                }
                await page.request.delete(`/api/lists/${listId}`)
            }
        }
    })

    test('顶部添加消费者插入顺序', async ({ page }) => {
        const suffix = Date.now().toString(36)
        const taskIds: string[] = []
        let listId = ''
        try {
            await resetPreferences(page)
            const list = await (await page.request.post('/api/lists', {
                data: { name: `E2E 偏好 ${suffix}` },
            })).json() as { id: string }
            listId = list.id

            for (const title of [`A ${suffix}`, `B ${suffix}`]) {
                const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
                    data: { title },
                })).json() as CreatedTask
                taskIds.push(task.id)
            }

            await gotoHydrated(page, `/lists/${listId}`)
            await expect(page.locator('.task-item__title')).toHaveText([`B ${suffix}`, `A ${suffix}`])

            const input = page.getByLabel('快捷添加任务标题')
            await input.fill(`C ${suffix}`)
            await input.press('Enter')
            await expect(page.locator('.task-item__title')).toHaveText([`C ${suffix}`, `B ${suffix}`, `A ${suffix}`])

            await page.request.put('/api/settings/preferences', { data: { addToTop: false } })
            await page.reload()
            await waitForHydration(page)
            await input.fill(`D ${suffix}`)
            await input.press('Enter')
            await expect(page.locator('.task-item__title')).toHaveText([`C ${suffix}`, `B ${suffix}`, `A ${suffix}`, `D ${suffix}`])

            await page.reload()
            await expect(page.locator('.task-item__title')).toHaveText([`C ${suffix}`, `B ${suffix}`, `A ${suffix}`, `D ${suffix}`])

            const tasks = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as CreatedTask[]
            taskIds.push(...tasks.map((task) => task.id))
        } finally {
            await resetPreferences(page)
            for (const id of new Set(taskIds)) {
                await page.request.delete(`/api/tasks/${id}`)
            }
            if (listId) {
                await page.request.delete(`/api/lists/${listId}`)
            }
        }
    })
})
