import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test, type APIRequestContext } from '@playwright/test'

const outDir = 'artifacts/ui-audit/2026-12-24-u1'

interface CreatedIds {
    listId?: string
    taskId?: string
    agentId?: string
}

async function createAwaitingTask(request: APIRequestContext, suffix: string, ids: CreatedIds): Promise<CreatedIds> {
    const list = await (await request.post('/api/lists', {
        data: { name: `E2E B24 基线 ${suffix}` },
    })).json() as { id: string }
    ids.listId = list.id
    const task = await (await request.post(`/api/lists/${list.id}/tasks`, {
        data: { title: `B24 验收卡片 ${suffix}`, notes: '请核对空队列与驳回弹窗视觉基线' },
    })).json() as { id: string }
    ids.taskId = task.id
    const agent = await (await request.post('/api/agents', {
        data: { name: `B24 agent ${suffix}`, scopes: ['tasks:read', 'tasks:write'], monthlyBudgetUsd: 5 },
    })).json() as { id: string, token: string }
    ids.agentId = agent.id
    await request.post(`/api/tasks/${task.id}/assign`, { data: { agentId: agent.id } })
    const auth = { Authorization: `Bearer ${agent.token}` }
    await request.post(`/api/agent/tasks/${task.id}/complete`, { headers: auth })
    return ids
}

async function cleanup(request: APIRequestContext, ids: CreatedIds): Promise<void> {
    if (ids.taskId) {
        await request.delete(`/api/tasks/${ids.taskId}`).catch(() => undefined)
    }
    if (ids.listId) {
        await request.delete(`/api/lists/${ids.listId}`).catch(() => undefined)
    }
    if (ids.agentId) {
        await request.delete(`/api/agents/${ids.agentId}`).catch(() => undefined)
    }
}

const EMPTY_TEXT: Record<'zh-CN' | 'en-US', string> = {
    'zh-CN': '暂无待验收任务',
    'en-US': 'No tasks awaiting review',
}
const REJECT_REASON: Record<'zh-CN' | 'en-US', string> = {
    'zh-CN': '缺少风险章节与回滚说明，请补充接口边界、失败恢复与对既有离线队列的影响后重新提交。',
    'en-US': 'Missing risk chapter and rollback plan. Please add API boundaries, failure recovery details, and the impact on offline queues before resubmitting this task for review.',
}

test('B24 AI 验收空队列与驳回弹窗视觉基线（桌面 / 移动 × 亮暗 × zh/en）', async ({ browser, context }) => {
    if (test.info().project.name !== 'chromium') {
        test.skip()
        return
    }
    test.setTimeout(120_000)
    mkdirSync(resolve(process.cwd(), outDir), { recursive: true })
    const storageState = await context.storageState()
    const suffix = Date.now().toString(36)
    const metrics: Array<Record<string, unknown>> = []
    const ids: CreatedIds = {}

    async function openReviewPage(locale: 'zh-CN' | 'en-US', theme: 'light' | 'dark', viewport: { name: string, width: number, height: number }) {
        const pageContext = await browser.newContext({
            baseURL: 'http://127.0.0.1:3000',
            storageState,
            viewport: { width: viewport.width, height: viewport.height },
        })
        await pageContext.addCookies([{ name: 'caomei-todo-locale', value: locale, domain: '127.0.0.1', path: '/' }])
        await pageContext.addInitScript((mode) => {
            localStorage.setItem('caomei-todo-theme', mode)
        }, theme)
        const page = await pageContext.newPage()
        const pageErrors: string[] = []
        const consoleErrors: string[] = []
        page.on('pageerror', (error) => pageErrors.push(error.message))
        page.on('console', (message) => {
            if (message.type() === 'error') {
                consoleErrors.push(message.text())
            }
        })
        await page.goto('/ai/review')
        await page.waitForLoadState('networkidle')
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
        return { pageContext, page, pageErrors, consoleErrors }
    }

    const combos = [
        { locale: 'zh-CN' as const, theme: 'light' as const, viewport: { name: 'desktop', width: 1440, height: 900 } },
        { locale: 'zh-CN' as const, theme: 'dark' as const, viewport: { name: 'desktop', width: 1440, height: 900 } },
        { locale: 'en-US' as const, theme: 'light' as const, viewport: { name: 'desktop', width: 1440, height: 900 } },
        { locale: 'en-US' as const, theme: 'dark' as const, viewport: { name: 'desktop', width: 1440, height: 900 } },
        { locale: 'zh-CN' as const, theme: 'light' as const, viewport: { name: 'mobile', width: 390, height: 844 } },
        { locale: 'zh-CN' as const, theme: 'dark' as const, viewport: { name: 'mobile', width: 390, height: 844 } },
        { locale: 'en-US' as const, theme: 'light' as const, viewport: { name: 'mobile', width: 390, height: 844 } },
        { locale: 'en-US' as const, theme: 'dark' as const, viewport: { name: 'mobile', width: 390, height: 844 } },
    ]

    try {
        // 空队列基线：独立数据库初始无待验收卡片。
        const initial = await (await context.request.get('/api/ai/review')).json() as unknown[]
        expect(initial).toHaveLength(0)
        for (const combo of combos) {
            const { pageContext, page, pageErrors, consoleErrors } = await openReviewPage(combo.locale, combo.theme, combo.viewport)
            try {
                await expect(page.locator('.review-page__state').first()).toBeVisible()
                await expect(page.locator('.review-page__state').first()).toContainText(EMPTY_TEXT[combo.locale])
                expect(pageErrors, JSON.stringify(combo)).toEqual([])
                expect(consoleErrors, JSON.stringify(combo)).toEqual([])
                const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
                expect(overflow).toBeLessThanOrEqual(1)
                const file = `${outDir}/b24-empty-${combo.viewport.name}-${combo.theme}-${combo.locale}.png`
                await page.screenshot({ path: resolve(process.cwd(), file) })
                metrics.push({
                    state: 'empty',
                    ...combo,
                    overflow,
                    stateText: (await page.locator('.review-page__state').first().textContent())?.trim(),
                    pageErrors,
                    consoleErrors,
                    screenshot: file,
                })
            } finally {
                await pageContext.close()
            }
        }

        await createAwaitingTask(context.request, suffix, ids)
        for (const combo of combos) {
            const { pageContext, page, pageErrors, consoleErrors } = await openReviewPage(combo.locale, combo.theme, combo.viewport)
            try {
                await expect(page.locator('.review-card')).toHaveCount(1)
                await page.locator('.review-card__actions').getByRole('button').nth(1).click()
                const dialog = page.getByRole('dialog')
                await expect(dialog).toBeVisible()
                await dialog.locator('textarea').fill(REJECT_REASON[combo.locale])
                expect(pageErrors, JSON.stringify(combo)).toEqual([])
                expect(consoleErrors, JSON.stringify(combo)).toEqual([])
                const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
                expect(overflow).toBeLessThanOrEqual(1)
                const dialogOverflow = await dialog.evaluate((node) => node.scrollWidth - node.clientWidth)
                expect(dialogOverflow).toBeLessThanOrEqual(1)
                const file = `${outDir}/b24-reject-${combo.viewport.name}-${combo.theme}-${combo.locale}.png`
                await page.screenshot({ path: resolve(process.cwd(), file) })
                metrics.push({
                    state: 'reject',
                    ...combo,
                    overflow,
                    dialogOverflow,
                    dialogTitle: (await dialog.locator('h2, h3').first().textContent())?.trim(),
                    pageErrors,
                    consoleErrors,
                    screenshot: file,
                })
            } finally {
                await pageContext.close()
            }
        }
    } finally {
        await cleanup(context.request, ids)
        writeFileSync(resolve(process.cwd(), outDir, 'b24-metrics.json'), `${JSON.stringify({ cells: metrics }, null, 2)}\n`)
    }
})
