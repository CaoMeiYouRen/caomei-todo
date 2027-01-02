import { expect, test, type Page } from '@playwright/test'
import { gotoHydrated, waitForHydration } from './hydration'

function localDateKey(date = new Date()): string {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

async function openFirstListItem(page: Page): Promise<void> {
    await page.locator('.task-item__main').first().click()
    await expect(page.locator('.task-detail')).toBeVisible({ timeout: 15_000 })
}

test('FAB 打开完整创建页，保存全部字段并返回来源筛选列表', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const suffix = Date.now().toString(36)
    const existingTagName = `已有标签${suffix}`
    const newTagName = `新标签${suffix}`
    const titleText = `完整创建任务 ${suffix}`
    let listId = ''
    let taskId = ''
    let existingTagId = ''

    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `完整创建列表 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const tag = await (await page.request.post('/api/tags', {
            data: { name: existingTagName },
        })).json() as { id: string }
        existingTagId = tag.id

        await page.goto(`/lists/${listId}`)
        await page.waitForLoadState('networkidle')
        await page.locator('.list-toolbar__sort').filter({ hasText: '标签' }).getByRole('combobox').click()
        await page.getByRole('option', { name: existingTagName }).click()
        await expect(page).toHaveURL(new RegExp(`tag=${existingTagId}`))

        const fab = page.locator('.task-fab')
        await expect(fab).toHaveAttribute('aria-label', '新建任务')
        await fab.click()
        await expect(page).toHaveURL(/\/tasks\/new/)
        await expect(page.locator('.task-create')).toBeVisible()
        const createUrl = new URL(page.url())
        expect(createUrl.searchParams.get('from')).toBe(`/lists/${listId}?tag=${existingTagId}`)
        expect(createUrl.searchParams.get('list')).toBe(listId)

        for (const label of ['标题', '所属列表', '到期日期', '开始时间', '重复', '新步骤', '新标签', '指派给', '提醒类型']) {
            await expect(page.getByLabel(label).first(), `${label} 字段`).toBeVisible()
        }

        await page.getByLabel('标题').fill(titleText)
        await page.getByLabel('新步骤').fill('审计步骤')
        await page.getByLabel('新步骤').press('Enter')
        await expect(page.locator('.task-create__step-item').filter({ hasText: '审计步骤' })).toBeVisible()
        await page.getByRole('checkbox', { name: existingTagName }).check()
        await page.getByLabel('新标签').fill(newTagName)
        await page.getByLabel('新标签').press('Enter')
        await expect(page.locator('.tag-chip').filter({ hasText: newTagName })).toBeVisible()

        await page.getByRole('button', { name: '标为重要' }).click()
        await expect(page.getByRole('button', { name: '取消重要' })).toHaveAttribute('aria-pressed', 'true')
        const myDaySwitch = page.getByRole('switch', { name: '加入我的一天' })
        await expect(myDaySwitch).toHaveAttribute('aria-checked', 'false')
        await myDaySwitch.click()
        await expect(myDaySwitch).toHaveAttribute('aria-checked', 'true')

        await page.getByRole('combobox', { name: '重复', exact: true }).click()
        await page.getByRole('option', { name: '每天', exact: true }).click()
        await page.locator('.task-create__date-actions').getByRole('button', { name: '今天', exact: true }).click()
        await page.locator('textarea').fill('完整创建备注')
        await page.getByRole('button', { name: '添加提醒' }).click()
        await expect(page.locator('.task-create__reminder-item')).toBeVisible()
        await page.getByRole('combobox', { name: '指派给', exact: true }).click()
        await page.getByRole('option').nth(1).click()
        await page.getByRole('button', { name: '保存任务' }).click()

        await expect(page).toHaveURL(/\/tasks\/(?!new)[^/?]+/, { timeout: 15_000 })
        taskId = new URL(page.url()).pathname.split('/').pop() ?? ''
        await expect(page.locator('.task-detail')).toBeVisible({ timeout: 15_000 })
        expect(new URL(page.url()).searchParams.get('from')).toBe(`/lists/${listId}?tag=${existingTagId}`)

        const created = await (await page.request.get(`/api/tasks/${taskId}`)).json() as {
            title: string
            notes: string | null
            importance: number
            dueAt: string | null
            myDayOn: string | null
            rrule: string | null
            steps: Array<{ title: string }>
            tags: Array<{ name: string }>
        }
        expect(created).toMatchObject({
            title: titleText,
            notes: '完整创建备注',
            importance: 1,
            myDayOn: localDateKey(),
            rrule: 'FREQ=DAILY',
        })
        expect(created.dueAt).toBeTruthy()
        expect(created.steps.map((item) => item.title)).toContain('审计步骤')
        expect(created.tags.map((item) => item.name)).toEqual(expect.arrayContaining([existingTagName, newTagName]))
        const reminders = await (await page.request.get(`/api/tasks/${taskId}/reminders`)).json() as Array<{ anchor: string }>
        expect(reminders).toHaveLength(1)
        expect(reminders[0]?.anchor).toBe('due')

        await page.getByRole('button', { name: '返回', exact: true }).click()
        await expect(page).toHaveURL(new RegExp(`/lists/${listId}\\?tag=${existingTagId}`))
        await expect(page.locator('.task-item').filter({ hasText: titleText })).toBeVisible()
    } finally {
        if (taskId) {
            await page.request.delete(`/api/tasks/${taskId}`)
        }
        const tags = await (await page.request.get('/api/tags')).json() as Array<{ id: string, name: string }>
        for (const tag of tags.filter((item) => item.name === newTagName || item.name === existingTagName)) {
            await page.request.delete(`/api/tags/${tag.id}`)
        }
        if (existingTagId) {
            await page.request.delete(`/api/tags/${existingTagId}`)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})

test('快捷添加保持原行为，FAB 不聚焦快捷输入且取消不创建任务', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    const suffix = Date.now().toString(36)
    const quickTitle = `快捷任务 ${suffix}`
    const draftTitle = `取消创建 ${suffix}`
    let listId = ''

    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `快捷与取消 ${suffix}` },
        })).json() as { id: string }
        listId = list.id

        await page.goto(`/lists/${listId}`)
        await page.waitForLoadState('networkidle')
        const quickInput = page.getByLabel('快捷添加任务标题')
        await quickInput.fill(quickTitle)
        await quickInput.press('Enter')
        await expect(page.locator('.task-item').filter({ hasText: quickTitle })).toBeVisible()

        await page.locator('.task-fab').click()
        await expect(page).toHaveURL(/\/tasks\/new/)
        await expect(page.locator('.task-create')).toBeVisible()
        await page.getByRole('button', { name: '保存任务' }).click()
        await expect(page.getByRole('alert').filter({ hasText: '请输入任务标题' })).toBeVisible()
        await expect(page).toHaveURL(/\/tasks\/new/)
        await page.getByLabel('标题').fill(draftTitle)
        await page.getByRole('button', { name: '取消', exact: true }).click()
        await expect(page).toHaveURL(new RegExp(`/lists/${listId}$`))
        await expect(page.locator('.task-item').filter({ hasText: draftTitle })).toHaveCount(0)

        const tasks = await (await page.request.get(`/api/lists/${listId}/tasks`)).json() as Array<{ title: string, id: string }>
        expect(tasks.map((item) => item.title)).toEqual([quickTitle])
        for (const task of tasks) {
            await page.request.delete(`/api/tasks/${task.id}`)
        }
    } finally {
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})

test('从搜索、我的一天、重要、日历与深链进入详情后返回来源或回退列表', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const suffix = Date.now().toString(36)
    const keyword = `返回来源${suffix}`
    const today = localDateKey()
    const seed = new Date()
    seed.setHours(10, 0, 0, 0)
    const startIso = seed.toISOString()
    const endIso = new Date(seed.getTime() + 3_600_000).toISOString()
    let listId = ''
    let taskId = ''

    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `返回来源列表 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: {
                title: keyword,
                importance: 1,
                myDayOn: today,
                scheduledStart: startIso,
                scheduledEnd: endIso,
            },
        })).json() as { id: string }
        taskId = task.id

        // 搜索：页面查询参数随搜索同步，页面内返回与浏览器返回都回到带查询的搜索页
        await page.goto('/search')
        await page.waitForLoadState('networkidle')
        await page.getByLabel('搜索关键词').fill(keyword)
        await page.getByLabel('搜索关键词').press('Enter')
        await expect(page.locator('.task-item').filter({ hasText: keyword })).toBeVisible()
        const searchUrl = page.url()
        expect(new URL(searchUrl).searchParams.get('q')).toBe(keyword)
        await openFirstListItem(page)
        expect(new URL(page.url()).searchParams.get('from')).toBe(`/search?q=${encodeURIComponent(keyword)}`)
        await page.getByRole('button', { name: '返回', exact: true }).click()
        await expect(page).toHaveURL(searchUrl)
        await expect(page.getByLabel('搜索关键词')).toHaveValue(keyword)

        await openFirstListItem(page)
        await page.goBack()
        await expect(page).toHaveURL(searchUrl)
        await expect(page.getByLabel('搜索关键词')).toHaveValue(keyword)

        // 包含已完成筛选也同步到 URL，并随 from 返回恢复
        await page.locator('.search-filter input[type="checkbox"]').check()
        await expect(page).toHaveURL(/includeCompleted=true/)
        await expect(page.locator('.task-item').filter({ hasText: keyword })).toBeVisible()
        const searchCompletedUrl = page.url()
        await openFirstListItem(page)
        const completedFrom = new URL(page.url()).searchParams.get('from') ?? ''
        const parsedCompletedFrom = new URL(completedFrom, 'http://local')
        expect(parsedCompletedFrom.pathname).toBe('/search')
        expect(parsedCompletedFrom.searchParams.get('q')).toBe(keyword)
        expect(parsedCompletedFrom.searchParams.get('includeCompleted')).toBe('true')
        await page.getByRole('button', { name: '返回', exact: true }).click()
        await expect(page).toHaveURL(searchCompletedUrl)
        await expect(page.locator('.search-filter input[type="checkbox"]')).toBeChecked()

        // 我的一天
        await page.goto('/smart/my-day')
        await page.waitForLoadState('networkidle')
        await openFirstListItem(page)
        await page.getByRole('button', { name: '返回', exact: true }).click()
        await expect(page).toHaveURL(/\/smart\/my-day$/)
        await expect(page.locator('.task-item').filter({ hasText: keyword })).toBeVisible()

        // 重要
        await page.goto('/smart/important')
        await page.waitForLoadState('networkidle')
        await openFirstListItem(page)
        await page.getByRole('button', { name: '返回', exact: true }).click()
        await expect(page).toHaveURL(/\/smart\/important$/)

        // 日历（保留 view / date）
        const calendarUrl = `/calendar?date=${today}&view=week`
        await page.goto(calendarUrl)
        await page.waitForLoadState('networkidle')
        await page.locator('.calendar-event').filter({ hasText: keyword }).click()
        await expect(page).toHaveURL(new RegExp(`/tasks/${taskId}`))
        await page.getByRole('button', { name: '返回', exact: true }).click()
        await expect(page).toHaveURL(new RegExp(`/calendar\\?date=${today}&view=week`))

        // 刷新详情后仍按 from 返回来源页（无历史条目时 replace，不产生循环）
        await page.goto(`/tasks/${taskId}?from=${encodeURIComponent(`/search?q=${encodeURIComponent(keyword)}`)}`)
        await page.reload()
        await waitForHydration(page)
        await expect(page.locator('.task-detail')).toBeVisible({ timeout: 15_000 })
        await page.getByRole('button', { name: '返回', exact: true }).click()
        await expect(page).toHaveURL(new RegExp(`/search\\?q=${encodeURIComponent(keyword)}`))

        // 直接深链无 from 回退列表
        await gotoHydrated(page, `/tasks/${taskId}`)
        await expect(page.locator('.task-detail')).toBeVisible({ timeout: 15_000 })
        await page.getByRole('button', { name: '返回', exact: true }).click()
        await expect(page).toHaveURL(/\/lists$/)

        // 恶意 / 点段绕过来源按非法处理，回退列表而非任务内部或协议相对地址
        for (const maliciousFrom of ['/x/..//tasks/new', '/a/../..//offline', '//evil.example/path']) {
            await gotoHydrated(page, `/tasks/${taskId}?from=${encodeURIComponent(maliciousFrom)}`)
            await expect(page.locator('.task-detail')).toBeVisible({ timeout: 15_000 })
            await page.getByRole('button', { name: '返回', exact: true }).click()
            await expect(page, maliciousFrom).toHaveURL(/\/lists$/)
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
