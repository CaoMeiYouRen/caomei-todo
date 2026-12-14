import { expect, test } from '@playwright/test'

const viewports = [
    { width: 320, height: 700 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
]

const themes = ['light', 'dark'] as const

test('component and shell visual baselines', async ({ page }) => {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(500)
    await page.getByLabel('邮箱').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
    await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 })

    for (const theme of themes) {
        await page.evaluate((value) => {
            localStorage.setItem('caomei-todo-theme', value)
        }, theme)

        for (const viewport of viewports) {
            await page.setViewportSize(viewport)
            const suffix = `${viewport.width}x${viewport.height}-${theme}`

            await page.goto('/styleguide')
            await page.waitForTimeout(250)
            await expect(page.locator('.task-list-header')).toHaveScreenshot(`list-header-${suffix}.png`)
            await expect(page.locator('.task-row').first()).toHaveScreenshot(`task-row-${suffix}.png`)
            await expect(page.locator('.task-detail')).toHaveScreenshot(`task-detail-${suffix}.png`)

            await page.goto('/')
            await page.waitForTimeout(250)
            await expect(page).toHaveScreenshot(`shell-${suffix}.png`, { fullPage: true })
        }
    }
})

test('reminder card visual baselines', async ({ page }) => {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('邮箱').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
    await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 })

    const suffix = Date.now().toString(36)
    let listId = ''
    let taskId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `视觉提醒 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: {
                title: '提醒视觉基线',
                dueAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            },
        })).json() as { id: string }
        taskId = task.id
        await page.request.post(`/api/tasks/${taskId}/reminders`, {
            data: {
                anchor: 'due',
                offsetSeconds: -900,
                channels: ['webpush'],
                escalateAfterSeconds: 300,
            },
        })

        for (const theme of themes) {
            await page.evaluate((value) => {
                localStorage.setItem('caomei-todo-theme', value)
            }, theme)
            for (const viewport of [
                { width: 320, height: 700 },
                { width: 390, height: 844 },
                { width: 768, height: 1024 },
                { width: 1024, height: 768 },
                { width: 1440, height: 900 },
            ]) {
                await page.setViewportSize(viewport)
                await page.goto(`/tasks/${taskId}`)
                await page.waitForTimeout(300)
                await page.locator('.reminder-card').evaluate((element) => {
                    element.scrollIntoView({ block: 'center' })
                })
                await page.waitForTimeout(100)
                await expect(page.locator('.reminder-card')).toHaveScreenshot(`reminder-card-${viewport.width}x${viewport.height}-${theme}.png`)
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

test('management page visual baselines', async ({ page }) => {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('邮箱').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
    await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 })

    const pages = [
        { path: '/lists', name: 'lists' },
        { path: '/search', name: 'search' },
        { path: '/settings', name: 'settings' },
        { path: '/profile', name: 'profile' },
    ]

    for (const theme of themes) {
        await page.evaluate((value) => {
            localStorage.setItem('caomei-todo-theme', value)
        }, theme)
        for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
            await page.setViewportSize(viewport)
            for (const item of pages) {
                await page.goto(item.path)
                await page.waitForTimeout(300)
                await expect(page).toHaveScreenshot(`page-${item.name}-${viewport.width}x${viewport.height}-${theme}.png`, { fullPage: true })
            }
        }
    }
})

test('AI review page visual baselines', async ({ page }) => {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('邮箱').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
    await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 })

    const suffix = Date.now().toString(36)
    let listId = ''
    let taskId = ''
    let agentId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `视觉 AI 验收 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: { title: '写一页调研摘要', notes: '请给出三条结论与风险' },
        })).json() as { id: string }
        taskId = task.id
        const agent = await (await page.request.post('/api/agents', {
            data: { name: '调研助手', scopes: ['tasks:read', 'tasks:write'], monthlyBudgetUsd: 5 },
        })).json() as { id: string, token: string }
        agentId = agent.id

        await page.request.post(`/api/tasks/${taskId}/assign`, { data: { agentId } })
        const auth = { Authorization: `Bearer ${agent.token}` }
        await page.request.post(`/api/agent/tasks/${taskId}/artifacts`, {
            headers: auth,
            data: { kind: 'summary', label: '摘要', location: '结论一；结论二；结论三' },
        })
        await page.request.post(`/api/agent/tasks/${taskId}/complete`, { headers: auth })

        for (const theme of themes) {
            await page.evaluate((value) => {
                localStorage.setItem('caomei-todo-theme', value)
            }, theme)
            for (const viewport of [
                { width: 320, height: 700 },
                { width: 390, height: 844 },
                { width: 1440, height: 900 },
            ]) {
                await page.setViewportSize(viewport)
                await page.goto('/ai/review')
                await expect(page.locator('.review-card').first()).toBeVisible()
                await page.waitForTimeout(300)
                await expect(page).toHaveScreenshot(`page-ai-review-${viewport.width}x${viewport.height}-${theme}.png`, { fullPage: true })
            }
        }
    } finally {
        if (taskId) {
            await page.request.delete(`/api/tasks/${taskId}`).catch(() => undefined)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`).catch(() => undefined)
        }
        if (agentId) {
            await page.request.delete(`/api/agents/${agentId}`).catch(() => undefined)
        }
    }
})

test('calendar visual baselines', async ({ page }) => {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('邮箱').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
    await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 })

    const suffix = Date.now().toString(36)
    let listId = ''
    let taskId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `视觉日历 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: {
                title: '日历视觉基线',
                dueAt: '2030-01-09T09:00:00.000Z',
                dueTz: 'UTC',
                scheduledStart: '2030-01-09T02:00:00.000Z',
                scheduledEnd: '2030-01-09T03:00:00.000Z',
            },
        })).json() as { id: string }
        taskId = task.id

        for (const theme of themes) {
            await page.evaluate((value) => {
                localStorage.setItem('caomei-todo-theme', value)
            }, theme)
            for (const viewport of [
                { width: 320, height: 700 },
                { width: 390, height: 844 },
                { width: 768, height: 1024 },
                { width: 1024, height: 768 },
                { width: 1440, height: 900 },
                { width: 1920, height: 1080 },
            ]) {
                await page.setViewportSize(viewport)
                await page.goto('/calendar?date=2030-01-07&view=week')
                await expect(page.locator('.calendar-event').first()).toBeVisible()
                await page.waitForTimeout(250)
                await expect(page).toHaveScreenshot(`page-calendar-${viewport.width}x${viewport.height}-${theme}.png`, { fullPage: true })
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
