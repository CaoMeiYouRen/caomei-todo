import { expect, test } from '@playwright/test'
import { gotoHydrated, waitForHydration } from './hydration'

interface ReminderResponse {
    id: string
    anchor: string
    offsetSeconds: number | null
    channels: string[]
}

test('任务详情添加、修改与删除提醒', async ({ page }) => {
    const suffix = Date.now().toString(36)
    let listId = ''
    let taskId = ''

    try {
        const list = await (await page.request.post('/api/lists', {
            data: { name: `E2E 提醒 ${suffix}` },
        })).json() as { id: string }
        listId = list.id
        const task = await (await page.request.post(`/api/lists/${listId}/tasks`, {
            data: {
                title: `提醒测试任务 ${suffix}`,
                dueAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            },
        })).json() as { id: string }
        taskId = task.id

        await gotoHydrated(page, `/tasks/${taskId}`)
        await expect(page.locator('.reminder-card')).toBeVisible()
        await expect(page.getByText('还没有提醒')).toBeVisible()

        await page.getByLabel('提前分钟数').fill('15')
        await page.getByRole('button', { name: '添加提醒' }).click()
        await expect(page.locator('.reminder-item')).toHaveCount(1)
        await expect(page.locator('.reminder-item__label')).toContainText('到期前 15 分钟')

        const reminders = await (await page.request.get(`/api/tasks/${taskId}/reminders`)).json() as ReminderResponse[]
        expect(reminders).toHaveLength(1)
        expect(reminders[0]?.anchor).toBe('due')
        expect(reminders[0]?.offsetSeconds).toBe(-900)

        const item = page.locator('.reminder-item')
        await item.getByRole('button', { name: '编辑' }).click()
        await page.getByLabel('提前分钟数').fill('30')
        await page.getByRole('button', { name: '保存修改' }).click()
        await expect(item.locator('.reminder-item__label')).toContainText('到期前 30 分钟')

        // 同一时间点不允许再添加一条（否则同一渠道会在同一时刻推多次）。
        await page.getByLabel('提前分钟数').fill('30')
        await page.getByRole('button', { name: '添加提醒' }).click()
        await expect(page.locator('.reminder-error')).toContainText('同一时间已有提醒')
        await expect(page.locator('.reminder-item')).toHaveCount(1)

        // 只有浏览器推送被默认列出：没有配置外部通道时不展示 18 种渠道。
        const channelBoxes = page.locator('.reminder-channels .caomei-checkbox')
        await expect(channelBoxes).toHaveCount(1)
        await expect(page.locator('.reminder-hint--channels')).toContainText('还没有配置外部通道')

        // 配置一个 ntfy 通道后，仅该通道出现在可选列表。
        const channel = await (await page.request.post('/api/notification-channels', {
            data: { kind: 'ntfy', label: 'E2E ntfy', config: { NTFY_URL: 'https://ntfy.sh', NTFY_TOPIC: `e2e-${suffix}` } },
        })).json() as { id: string }
        await page.reload()
        await waitForHydration(page)
        await expect(page.locator('.reminder-channels .caomei-checkbox')).toHaveCount(2)
        await expect(page.locator('.reminder-channels')).toContainText('ntfy')
        await page.request.delete(`/api/notification-channels/${channel.id}`)

        await item.getByRole('button', { name: '删除' }).click()
        await expect(page.getByText('还没有提醒')).toBeVisible()
        const after = await (await page.request.get(`/api/tasks/${taskId}/reminders`)).json() as ReminderResponse[]
        expect(after).toEqual([])
    } finally {
        if (taskId) {
            await page.request.delete(`/api/tasks/${taskId}`)
        }
        if (listId) {
            await page.request.delete(`/api/lists/${listId}`)
        }
    }
})
