import { expect, test } from '@playwright/test'
import { gotoHydrated } from './hydration'

function localDateKey(date = new Date()): string {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
}

test('智能清单计数、分组与搜索', async ({ page }) => {
    const suffix = Date.now().toString(36)
    const keyword = `E2E搜索${suffix}`
    const taskIds: string[] = []
    let listId = ''

    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 智能清单 ${suffix}` },
        })).json() as { id: string }
        listId = list.id

        const create = async (data: Record<string, unknown>): Promise<string> => {
            const task = await (await page.request.post(`/api/lists/${listId}/tasks`, { data })).json() as { id: string }
            taskIds.push(task.id)
            return task.id
        }

        await create({
            title: `${keyword} 今天`,
            importance: 1,
            myDayOn: localDateKey(),
            dueAt: new Date().toISOString(),
        })
        const doneId = await create({ title: `${keyword} 已完成` })
        await page.request.put(`/api/tasks/${doneId}`, { data: { status: 'done' } })

        await page.goto('/')
        await expect(page.locator('.task-item').filter({ hasText: keyword })).toHaveCount(1)
        await expect(page.locator('.main-nav__count').first()).toHaveText(/\d+/)

        await page.goto('/smart/important')
        await expect(page.locator('.task-item').filter({ hasText: keyword })).toHaveCount(1)

        await page.goto('/smart/planned')
        await expect(page.locator('.planned-section__title').filter({ hasText: '今天' })).toBeVisible()
        await expect(page.locator('.task-item').filter({ hasText: keyword })).toHaveCount(1)

        await gotoHydrated(page, '/smart/all')
        await expect(page.locator('.task-item').filter({ hasText: keyword })).toHaveCount(1)
        await expect(page.locator('.completed-toggle')).toBeVisible()
        await page.locator('.completed-toggle').click()
        await expect(page.locator('.task-item').filter({ hasText: keyword })).toHaveCount(2)

        await gotoHydrated(page, '/smart/completed')
        await expect(page.locator('.task-item').filter({ hasText: keyword })).toHaveCount(1)

        if ((page.viewportSize()?.width ?? 0) >= 1024) {
            await page.locator('.main-nav__link').filter({ hasText: '搜索' }).click()
        } else {
            await page.locator('.caomei-tabbar-item').filter({ hasText: '搜索' }).click()
        }
        await page.waitForURL(/\/search/)
        await page.getByLabel('搜索关键词').fill(keyword)
        await page.getByLabel('搜索关键词').press('Enter')
        await expect(page.locator('.task-item')).toHaveCount(1)
        await page.getByLabel('包含已完成任务').check()
        await expect(page.locator('.task-item')).toHaveCount(2)

        await page.getByLabel('搜索关键词').fill(`E2E 智能清单 ${suffix}`)
        await page.getByLabel('搜索关键词').press('Enter')
        await expect(page.locator('.search-list')).toHaveCount(1)
    } finally {
        for (const id of taskIds) {
            await page.request.delete(`/api/tasks/${id}`)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
