import { expect, test, type Page, type APIRequestContext } from '@playwright/test'
import { gotoHydrated } from './hydration'

interface CreatedIds {
    listId: string
    taskId: string
    agentId: string
    token: string
}

async function createAwaitingTask(
    request: APIRequestContext,
    suffix: string,
    options: { cost?: boolean } = {},
): Promise<CreatedIds> {
    const list = await (await request.post('/api/lists', {
        data: { name: `E2E AI 验收 ${suffix}` },
    })).json() as { id: string }
    const task = await (await request.post(`/api/lists/${list.id}/tasks`, {
        data: { title: `E2E 调研摘要 ${suffix}`, notes: '请给出三条结论' },
    })).json() as { id: string }
    const agent = await (await request.post('/api/agents', {
        data: {
            name: `E2E agent ${suffix}`,
            scopes: ['tasks:read', 'tasks:write'],
            monthlyBudgetUsd: 5,
        },
    })).json() as { id: string, token: string }

    await request.post(`/api/tasks/${task.id}/assign`, { data: { agentId: agent.id } })

    const auth = { Authorization: `Bearer ${agent.token}` }
    await request.post(`/api/agent/tasks/${task.id}/artifacts`, {
        headers: auth,
        data: { kind: 'summary', label: '摘要', location: '结论一；结论二；结论三' },
    })
    const run = await (await request.post('/api/agent/runs', {
        headers: auth,
        data: { taskId: task.id, model: 'e2e-model' },
    })).json() as { id: string }
    if (options.cost) {
        await request.put(`/api/agent/runs/${run.id}`, {
            headers: auth,
            data: { status: 'succeeded', tokensIn: 1000, tokensOut: 500 },
        })
    }
    await request.post(`/api/agent/tasks/${task.id}/complete`, { headers: auth })

    return { listId: list.id, taskId: task.id, agentId: agent.id, token: agent.token }
}

async function cleanup(request: APIRequestContext, ids: CreatedIds | null): Promise<void> {
    if (!ids) {
        return
    }
    await request.delete(`/api/tasks/${ids.taskId}`).catch(() => undefined)
    await request.delete(`/api/lists/${ids.listId}`).catch(() => undefined)
    await request.delete(`/api/agents/${ids.agentId}`).catch(() => undefined)
}

async function login(page: Page): Promise<void> {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('邮箱').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
    await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 })
}

test('待验收任务可确认完成，窄屏无横向溢出', async ({ page }) => {
    await login(page)
    const suffix = Date.now().toString(36)
    let ids: CreatedIds | null = null
    try {
        ids = await createAwaitingTask(page.request, suffix, { cost: true })

        for (const viewport of [
            { width: 320, height: 700 },
            { width: 390, height: 844 },
            { width: 1440, height: 900 },
        ]) {
            await page.setViewportSize(viewport)
            await gotoHydrated(page, '/ai/review')
            await expect(page.getByRole('heading', { name: 'AI 验收' })).toBeVisible()
            await expect(page.getByText(`E2E 调研摘要 ${suffix}`)).toBeVisible()
            await expect(page.getByText('摘要', { exact: true })).toBeVisible()
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
            expect(overflow).toBeLessThanOrEqual(1)
        }

        await page.getByRole('button', { name: '确认完成' }).click()
        await expect(page.getByText(`E2E 调研摘要 ${suffix}`)).toHaveCount(0)

        const task = await (await page.request.get(`/api/tasks/${ids.taskId}`)).json() as { status: string, completedAt: string | null }
        expect(task.status).toBe('done')
        expect(task.completedAt).toBeTruthy()
    } finally {
        await cleanup(page.request, ids)
    }
})

test('带原因驳回后任务回到 blocked_on_agent', async ({ page }) => {
    await login(page)
    const suffix = Date.now().toString(36)
    let ids: CreatedIds | null = null
    try {
        ids = await createAwaitingTask(page.request, suffix)
        await gotoHydrated(page, '/ai/review')
        await expect(page.getByText(`E2E 调研摘要 ${suffix}`)).toBeVisible()

        await page.getByRole('button', { name: '驳回' }).click()
        await page.getByLabel('驳回原因').fill('缺少风险章节')
        await page.getByRole('button', { name: '确认驳回' }).click()

        await expect(page.getByText(`E2E 调研摘要 ${suffix}`)).toHaveCount(0)

        const task = await (await page.request.get(`/api/tasks/${ids.taskId}`)).json() as { status: string }
        expect(task.status).toBe('blocked_on_agent')
    } finally {
        await cleanup(page.request, ids)
    }
})
