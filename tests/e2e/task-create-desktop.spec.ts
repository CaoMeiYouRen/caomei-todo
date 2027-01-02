import { expect, test } from '@playwright/test'
import { gotoHydrated } from './hydration'

interface CreatedList {
    id: string
    name: string
}

interface TaskResponse {
    id: string
    title: string
    notes: string | null
    importance: number
    dueAt: string | null
    tags: Array<{ name: string }>
}

test('桌面端添加入口圆形加号进入完整新建任务，快捷添加占位与可访问名明确区分，移动端保留 FAB', async ({ page }) => {
    const suffix = Date.now().toString(36)
    const titleText = `桌面完整创建 ${suffix}`
    const tagName = `桌面标签${suffix}`
    let listId = ''
    let taskId = ''
    let tagId = ''
    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `桌面创建列表 ${suffix}` },
        })).json() as CreatedList
        listId = list.id

        await page.setViewportSize({ width: 1280, height: 900 })
        await gotoHydrated(page, `/lists/${listId}`)
        await expect(page.locator('.task-create-entry')).toHaveCount(0)
        await expect(page.locator('.smart-pane__create')).toHaveCount(0)
        await expect(page.locator('.task-fab')).toBeHidden()
        const entry = page.locator('.add-task-row__plus')
        await expect(entry).toBeVisible()
        await expect(entry).toHaveAttribute('aria-label', '新建任务（完整表单）')
        const quickInput = page.getByLabel('快捷添加任务标题')
        await expect(quickInput).toHaveAttribute('placeholder', '快捷添加任务，回车保存')

        // 键盘可达：从快捷输入 Shift+Tab 回到圆形加号，焦点轮廓可见并回车激活。
        await quickInput.focus()
        await page.keyboard.press('Shift+Tab')
        await expect(entry).toBeFocused()
        expect(await entry.evaluate((element) => element.matches(':focus-visible'))).toBe(true)
        expect(await entry.evaluate((element) => getComputedStyle(element).outlineWidth)).not.toBe('0px')
        await page.keyboard.press('Enter')
        await expect(page).toHaveURL(/\/tasks\/new/)
        await expect(page.locator('.task-create')).toBeVisible()
        const createUrl = new URL(page.url())
        expect(createUrl.searchParams.get('list')).toBe(listId)
        expect(createUrl.searchParams.get('from')).toBe(`/lists/${listId}`)
        for (const label of ['标题', '所属列表', '到期日期', '新标签', '提醒类型']) {
            await expect(page.getByLabel(label).first(), `${label} 字段`).toBeVisible()
        }

        await page.getByLabel('标题').fill(titleText)
        await page.locator('textarea').fill('桌面完整创建备注')
        await page.getByRole('button', { name: '标为重要' }).click()
        await page.locator('.task-create__date-actions').getByRole('button', { name: '今天', exact: true }).click()
        await page.getByLabel('新标签').fill(tagName)
        await page.getByLabel('新标签').press('Enter')
        await expect(page.locator('.tag-chip').filter({ hasText: tagName })).toBeVisible()
        await page.getByRole('button', { name: '保存任务' }).click()

        await expect(page).toHaveURL(/\/tasks\/(?!new)[^/?]+/, { timeout: 15_000 })
        taskId = new URL(page.url()).pathname.split('/').pop() ?? ''
        await expect(page.locator('.task-detail')).toBeVisible({ timeout: 15_000 })
        const created = await (await page.request.get(`/api/tasks/${taskId}`)).json() as TaskResponse
        expect(created).toMatchObject({ title: titleText, notes: '桌面完整创建备注', importance: 1 })
        expect(created.dueAt).toBeTruthy()
        expect(created.tags.some((tag) => tag.name === tagName)).toBe(true)
        const tags = await (await page.request.get('/api/tags')).json() as Array<{ id: string, name: string }>
        tagId = tags.find((tag) => tag.name === tagName)?.id ?? ''

        // 智能清单页桌面端同样通过添加入口圆形加号进入完整创建，不再出现顶部红色文字按钮。
        await page.setViewportSize({ width: 1280, height: 900 })
        await gotoHydrated(page, '/smart/all')
        await expect(page.locator('.smart-pane__create')).toHaveCount(0)
        await expect(page.locator('.task-fab')).toBeHidden()
        const smartEntry = page.locator('.add-task-row__plus')
        await expect(smartEntry).toBeVisible()
        await expect(smartEntry).toHaveAttribute('aria-label', '新建任务（完整表单）')
        await page.getByLabel('快捷添加任务标题').focus()
        await page.keyboard.press('Shift+Tab')
        await expect(smartEntry).toBeFocused()
        await page.keyboard.press('Space')
        await expect(page).toHaveURL(/\/tasks\/new/)
        expect(new URL(page.url()).searchParams.get('from')).toBe('/smart/all')

        // 我的一天：快捷添加占位明确标注回车快捷添加，圆形加号打开完整表单并携带我的一天默认值。
        await gotoHydrated(page, '/smart/my-day')
        await expect(page.locator('.smart-pane__create')).toHaveCount(0)
        await expect(page.locator('.task-fab')).toBeHidden()
        await expect(page.getByLabel('快捷添加任务标题')).toHaveAttribute('placeholder', '快捷添加到我的一天，回车保存')
        const myDayEntry = page.locator('.add-task-row__plus')
        await expect(myDayEntry).toBeVisible()
        await myDayEntry.click()
        await expect(page).toHaveURL(/\/tasks\/new/)
        const myDayUrl = new URL(page.url())
        expect(myDayUrl.searchParams.get('from')).toBe('/smart/my-day')
        expect(myDayUrl.searchParams.get('myDayOn')).toMatch(/^\d{4}-\d{2}-\d{2}$/)

        // 移动端完整新建由 FAB 承担，避免与行内圆形加号重复；快捷添加行保留。
        await page.setViewportSize({ width: 390, height: 844 })
        await gotoHydrated(page, `/lists/${listId}`)
        await expect(page.locator('.task-create-entry')).toHaveCount(0)
        await expect(page.locator('.task-fab')).toBeVisible()
        await expect(page.locator('.task-fab')).toHaveAttribute('aria-label', '新建任务')
        await expect(page.locator('.add-task-row__plus')).toBeHidden()
        await expect(page.getByLabel('快捷添加任务标题')).toHaveAttribute('placeholder', '快捷添加任务，回车保存')
    } finally {
        if (taskId) {
            await page.request.delete(`/api/tasks/${taskId}`)
        }
        if (tagId) {
            await page.request.delete(`/api/tags/${tagId}`)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
