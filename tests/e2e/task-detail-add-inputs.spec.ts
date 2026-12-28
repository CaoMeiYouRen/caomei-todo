import { expect, test, type Page } from '@playwright/test'
import { gotoHydrated } from './hydration'

interface InputMetrics {
    width: number
    height: number
    right: number
    borderTopWidth: string
    borderTopColor: string
    borderRadius: string
    backgroundColor: string
    paddingLeft: string
    paddingRight: string
    placeholderColor: string
    outlineStyle: string
    outlineWidth: string
    opacity: string
}

async function login(page: Page): Promise<void> {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('邮箱').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
    await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 })
}

async function readInputMetrics(page: Page, selector: string): Promise<InputMetrics> {
    return await page.locator(selector).evaluate((element) => {
        const input = element as HTMLInputElement
        const style = getComputedStyle(input)
        const box = input.getBoundingClientRect()
        return {
            width: box.width,
            height: box.height,
            right: box.right,
            borderTopWidth: style.borderTopWidth,
            borderTopColor: style.borderTopColor,
            borderRadius: style.borderRadius,
            backgroundColor: style.backgroundColor,
            paddingLeft: style.paddingLeft,
            paddingRight: style.paddingRight,
            placeholderColor: getComputedStyle(input, '::placeholder').color,
            outlineStyle: style.outlineStyle,
            outlineWidth: style.outlineWidth,
            opacity: style.opacity,
        }
    })
}

function expectVisibleInput(metrics: InputMetrics, viewportWidth: number): void {
    expect(metrics.borderTopWidth).toBe('1px')
    expect(metrics.borderTopColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(metrics.borderTopColor).not.toBe('transparent')
    expect(metrics.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(metrics.backgroundColor).not.toBe('transparent')
    expect(metrics.borderRadius).not.toBe('0px')
    expect(metrics.paddingLeft).toBe('12px')
    expect(metrics.paddingRight).toBe('12px')
    expect(metrics.placeholderColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(metrics.height).toBeGreaterThanOrEqual(viewportWidth <= 767 ? 44 : 40)
    expect(metrics.right).toBeLessThanOrEqual(viewportWidth + 1)
}

test('任务详情步骤与标签新增输入框默认可见、聚焦明显且行为不变', async ({ page }) => {
    const consoleErrors: string[] = []
    page.on('console', (message) => {
        if (message.type() === 'error') {
            consoleErrors.push(message.text())
        }
    })
    page.on('pageerror', (error) => consoleErrors.push(error.message))

    await login(page)
    const suffix = Date.now().toString(36)
    const tagName = `E2E输入标签${suffix}`
    let listId = ''
    let taskId = ''
    let tagId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `详情输入框 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: { title: `详情输入框任务 ${suffix}` },
        })).json() as { id: string }
        taskId = task.id

        for (const viewport of [
            { width: 360, height: 800 },
            { width: 390, height: 844 },
            { width: 1440, height: 900 },
        ]) {
            await page.setViewportSize(viewport)
            for (const theme of ['light', 'dark'] as const) {
                await page.evaluate((value) => {
                    localStorage.setItem('caomei-todo-theme', value)
                }, theme)
                await page.goto(`/tasks/${taskId}`)
                await expect(page.locator('.task-detail')).toBeVisible({ timeout: 15_000 })
                await page.waitForLoadState('networkidle')

                for (const selector of ['.step-add__input', '.tag-add__input']) {
                    const input = page.locator(selector)
                    await expect(input).toBeVisible()
                    const defaultMetrics = await readInputMetrics(page, selector)
                    expectVisibleInput(defaultMetrics, viewport.width)
                    expect(defaultMetrics.outlineStyle).not.toBe('solid')

                    await input.focus()
                    await page.waitForTimeout(200)
                    const focusedMetrics = await readInputMetrics(page, selector)
                    expect(focusedMetrics.outlineStyle).toBe('solid')
                    expect(focusedMetrics.outlineWidth).toBe('2px')
                    expect(focusedMetrics.borderTopColor).not.toBe(defaultMetrics.borderTopColor)

                    const disabledMetrics = await input.evaluate((element) => {
                        const field = element as HTMLInputElement
                        field.disabled = true
                        const style = getComputedStyle(field)
                        const snapshot = { opacity: style.opacity, backgroundColor: style.backgroundColor }
                        field.disabled = false
                        return snapshot
                    })
                    expect(Number(disabledMetrics.opacity)).toBeLessThan(1)
                    expect(disabledMetrics.backgroundColor).not.toBe(defaultMetrics.backgroundColor)
                }

                const overflow = await page.evaluate(() => {
                    const detail = document.querySelector<HTMLElement>('.task-detail')
                    return {
                        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                        detail: detail ? detail.scrollWidth - detail.clientWidth : 0,
                    }
                })
                expect(overflow.page, `${viewport.width}-${theme} 页面横向溢出`).toBeLessThanOrEqual(1)
                expect(overflow.detail, `${viewport.width}-${theme} 详情横向溢出`).toBeLessThanOrEqual(1)
            }
        }

        await page.setViewportSize({ width: 390, height: 844 })
        await gotoHydrated(page, `/tasks/${taskId}`)
        await expect(page.locator('.task-detail')).toBeVisible({ timeout: 15_000 })
        const stepInput = page.getByLabel('新步骤')
        const stepAddButton = page.locator('.step-add').getByRole('button', { name: '添加' })
        await expect(stepAddButton).toBeDisabled()
        await stepInput.press('Enter')
        await expect(page.locator('.step-item')).toHaveCount(0)
        await stepInput.fill('回车新增步骤')
        await expect(stepAddButton).toBeEnabled()
        await stepInput.press('Enter')
        await expect(page.locator('.step-item')).toHaveCount(1)
        await expect(stepInput).toHaveValue('')

        const tagInput = page.getByLabel('新标签')
        const tagAddButton = page.locator('.tag-add').getByRole('button', { name: '添加' })
        await expect(tagAddButton).toBeDisabled()
        await tagInput.fill(tagName)
        await expect(tagAddButton).toBeEnabled()
        await tagInput.press('Enter')
        await expect(page.locator('.tag-chip').filter({ hasText: tagName })).toBeVisible()
        await expect(tagInput).toHaveValue('')

        const tags = await (await page.request.get('/api/tags')).json() as Array<{ id: string, name: string }>
        tagId = tags.find((tag) => tag.name === tagName)?.id ?? ''
        expect(consoleErrors).toEqual([])
    } finally {
        if (tagId) {
            await page.request.delete(`/api/tags/${tagId}`)
        }
        if (taskId) {
            await page.request.delete(`/api/tasks/${taskId}`)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
