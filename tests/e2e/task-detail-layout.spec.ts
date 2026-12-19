import { expect, test, type Page } from '@playwright/test'

interface LayoutMetrics {
    pageOverflow: number
    detailOverflow: number
    picker: { right: number, bottom: number }
    dueButtons: Array<{ text: string, width: number, height: number, lines: number, top: number, left: number, right: number }>
    quickAction: { top: number, bottom: number, left: number, right: number }
    repeatLabel: { width: number, height: number, lines: number, top: number, left: number, right: number }
    repeatSelect: { width: number, height: number, top: number, left: number, right: number }
    quickActionsRow: { bottom: number }
    overlapQuick: boolean
}

async function login(page: Page): Promise<void> {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('邮箱').fill('admin@example.com')
    await page.getByLabel('密码').fill('admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 15_000 })
}

async function readMetrics(page: Page): Promise<LayoutMetrics> {
    return await page.evaluate(() => {
        const rect = (selector: string): DOMRect => {
            const element = document.querySelector<HTMLElement>(selector)
            if (!element) {
                throw new Error(`missing ${selector}`)
            }
            return element.getBoundingClientRect()
        }
        const lineCount = (element: Element): number => {
            const range = document.createRange()
            range.selectNodeContents(element)
            const tops = new Set(Array.from(range.getClientRects()).map((item) => Math.round(item.top)))
            return tops.size || 1
        }
        const picker = rect('.task-detail__due-picker')
        const detail = document.querySelector<HTMLElement>('.task-detail')!
        const dueButtons = Array.from(document.querySelectorAll<HTMLElement>('.task-detail__due-actions button')).map((button) => {
            const box = button.getBoundingClientRect()
            return {
                text: button.textContent?.trim() ?? '',
                width: box.width,
                height: box.height,
                lines: lineCount(button),
                top: box.top,
                left: box.left,
                right: box.right,
            }
        })
        const quickAction = rect('.task-detail__quick .quick-action')
        const quickActionsRow = rect('.task-detail__quick-actions')
        const repeatLabelElement = document.querySelector<HTMLElement>('.quick-repeat__label')!
        const repeatLabelBox = repeatLabelElement.getBoundingClientRect()
        const repeatSelect = rect('.quick-repeat .caomei-select__field')
        const overlapQuick = quickAction.top < repeatLabelBox.bottom - 1
            && repeatLabelBox.top < quickAction.bottom - 1
            && quickAction.left < repeatLabelBox.right - 1
            && repeatLabelBox.left < quickAction.right - 1
        return {
            pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            detailOverflow: detail.scrollWidth - detail.clientWidth,
            picker: { right: picker.right, bottom: picker.bottom },
            dueButtons,
            quickAction: { top: quickAction.top, bottom: quickAction.bottom, left: quickAction.left, right: quickAction.right },
            repeatLabel: {
                width: repeatLabelBox.width,
                height: repeatLabelBox.height,
                lines: lineCount(repeatLabelElement),
                top: repeatLabelBox.top,
                left: repeatLabelBox.left,
                right: repeatLabelBox.right,
            },
            repeatSelect: {
                width: repeatSelect.width,
                height: repeatSelect.height,
                top: repeatSelect.top,
                left: repeatSelect.left,
                right: repeatSelect.right,
            },
            quickActionsRow: { bottom: quickActionsRow.bottom },
            overlapQuick,
        }
    })
}

function expectNoVerticalSqueeze(metrics: LayoutMetrics, labels = ['今天', '明天']): void {
    expect(metrics.dueButtons.map((button) => button.text)).toEqual(labels)
    for (const button of metrics.dueButtons) {
        expect(button.width, `${button.text} 宽度`).toBeGreaterThanOrEqual(40)
        expect(button.height, `${button.text} 高度`).toBeLessThanOrEqual(44)
        expect(button.lines, `${button.text} 应单行`).toBe(1)
        expect(button.top, `${button.text} 应在日期输入框下方`).toBeGreaterThanOrEqual(metrics.picker.bottom - 1)
    }
    expect(metrics.repeatLabel.lines).toBe(1)
    expect(metrics.repeatLabel.width).toBeGreaterThanOrEqual(26)
    expect(metrics.overlapQuick).toBe(false)
    expect(metrics.repeatLabel.top).toBeGreaterThanOrEqual(metrics.quickActionsRow.bottom - 1)
    expect(metrics.pageOverflow).toBeLessThanOrEqual(1)
    expect(metrics.detailOverflow).toBeLessThanOrEqual(1)
}

test('任务详情快捷区在窄容器与宽容器中排版正确', async ({ page, context }) => {
    await login(page)
    const today = await page.evaluate(() => {
        const now = new Date()
        const month = String(now.getMonth() + 1).padStart(2, '0')
        const day = String(now.getDate()).padStart(2, '0')
        return `${now.getFullYear()}-${month}-${day}`
    })
    const suffix = Date.now().toString(36)
    let listId = ''
    let taskId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `详情排版 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: { title: `详情排版验证 ${suffix}`, myDayOn: today },
        })).json() as { id: string }
        taskId = task.id

        // 桌面 1024px 侧栏：详情容器约 380px，空间不足时日期快捷动作换到下方。
        await page.setViewportSize({ width: 1024, height: 768 })
        await page.goto(`/lists/${listId}?task=${taskId}`)
        await expect(page.locator('.task-detail')).toBeVisible({ timeout: 15_000 })
        await page.waitForLoadState('networkidle')
        const sidebarMetrics = await readMetrics(page)
        expectNoVerticalSqueeze(sidebarMetrics)
        expect(sidebarMetrics.repeatSelect.width).toBeGreaterThanOrEqual(220)

        // 移动独立详情页：窄视口同样无竖排、无溢出；重复行在快捷动作下方独立成行。
        for (const width of [320, 390, 430]) {
            await page.setViewportSize({ width, height: width === 430 ? 900 : 844 })
            await page.goto(`/tasks/${taskId}`)
            await expect(page.locator('.task-detail')).toBeVisible({ timeout: 15_000 })
            await page.waitForLoadState('networkidle')
            const metrics = await readMetrics(page)
            expectNoVerticalSqueeze(metrics)
            expect(metrics.repeatSelect.width).toBeGreaterThanOrEqual(200)
        }

        // 宽容器独立详情页：日期快捷动作回到输入框右侧，重复标签与下拉保持同一表单列。
        for (const width of [768, 1280]) {
            await page.setViewportSize({ width, height: width === 768 ? 1024 : 900 })
            await page.goto(`/tasks/${taskId}`)
            await expect(page.locator('.task-detail')).toBeVisible({ timeout: 15_000 })
            await page.waitForLoadState('networkidle')
            const wideMetrics = await readMetrics(page)
            expect(wideMetrics.pageOverflow).toBeLessThanOrEqual(1)
            expect(wideMetrics.detailOverflow).toBeLessThanOrEqual(1)
            for (const button of wideMetrics.dueButtons) {
                expect(button.lines).toBe(1)
                expect(button.left).toBeGreaterThanOrEqual(wideMetrics.picker.right)
                expect(button.width).toBeGreaterThanOrEqual(40)
            }
            expect(wideMetrics.repeatLabel.lines).toBe(1)
            expect(wideMetrics.overlapQuick).toBe(false)
            expect(wideMetrics.repeatLabel.top).toBeGreaterThanOrEqual(wideMetrics.quickActionsRow.bottom - 1)
            expect(wideMetrics.repeatSelect.width).toBeGreaterThanOrEqual(220)
            expect(wideMetrics.repeatSelect.width).toBeLessThanOrEqual(260)
            expect(Math.abs(wideMetrics.repeatLabel.top - wideMetrics.repeatSelect.top)).toBeLessThan(24)
        }

        // 英文长文案在窄侧栏下仍保持单行、不挤压。
        await context.addCookies([{ name: 'caomei-todo-locale', value: 'en-US', url: 'http://127.0.0.1:3000' }])
        await page.setViewportSize({ width: 1024, height: 768 })
        await page.goto(`/lists/${listId}?task=${taskId}`)
        await expect(page.locator('.task-detail')).toBeVisible({ timeout: 15_000 })
        await page.waitForLoadState('networkidle')
        const englishMetrics = await readMetrics(page)
        expectNoVerticalSqueeze(englishMetrics, ['Today', 'Tomorrow'])
        expect(englishMetrics.repeatLabel.lines).toBe(1)
        expect(englishMetrics.repeatLabel.width).toBeGreaterThanOrEqual(40)
        expect(englishMetrics.repeatSelect.width).toBeGreaterThanOrEqual(220)
    } finally {
        if (taskId) {
            await page.request.delete(`/api/tasks/${taskId}`).catch(() => undefined)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`).catch(() => undefined)
        }
    }
})
