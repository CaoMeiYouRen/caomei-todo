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

test('桌面端提供完整新建任务入口，提交完整字段后显示任务；移动端保留 FAB 且隐藏桌面入口', async ({ page }) => {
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
        const entry = page.locator('.task-create-entry button')
        await expect(entry).toBeVisible()
        await expect(entry).toHaveText('新建任务')
        await expect(page.locator('.task-fab')).toBeHidden()

        await entry.click()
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

        // 智能清单页桌面端同样有完整创建入口。
        await page.setViewportSize({ width: 1280, height: 900 })
        await gotoHydrated(page, '/smart/all')
        const smartEntry = page.locator('.smart-pane__create button')
        await expect(smartEntry).toBeVisible()
        await smartEntry.click()
        await expect(page).toHaveURL(/\/tasks\/new/)
        expect(new URL(page.url()).searchParams.get('from')).toBe('/smart/all')

        // 移动端隐藏桌面入口，保留 FAB。
        await page.setViewportSize({ width: 390, height: 844 })
        await gotoHydrated(page, `/lists/${listId}`)
        await expect(page.locator('.task-create-entry')).toBeHidden()
        await expect(page.locator('.task-fab')).toBeVisible()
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
