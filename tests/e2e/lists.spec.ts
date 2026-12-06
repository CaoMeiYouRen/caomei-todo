import { expect, test } from '@playwright/test'

interface ListSummary {
    id: string
    name: string
    groupId: string | null
}

interface ListsResponse {
    groups: Array<{ id: string, name: string }>
    lists: ListSummary[]
}

async function login(page: import('@playwright/test').Page): Promise<void> {
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await page.getByLabel('邮箱').fill(process.env.E2E_EMAIL ?? 'admin@example.com')
    await page.getByLabel('密码').fill(process.env.E2E_PASSWORD ?? 'admin-test-password')
    await page.getByRole('button', { name: '登录' }).click()
    await page.waitForURL((url) => !url.pathname.startsWith('/login'))
}

test('列表 CRUD、恢复与分组归属', async ({ page }) => {
    await login(page)

    const initial = await (await page.request.get('/api/lists')).json() as ListsResponse
    expect(initial.lists.length).toBeGreaterThan(0)

    const suffix = Date.now().toString(36)
    const created = await (await page.request.post('/api/lists', { data: { name: `E2E 列表 ${suffix}` } })).json() as ListSummary
    expect(created.id).toBeTruthy()

    await page.goto('/lists')
    await expect(page.getByRole('main').getByText(created.name)).toBeVisible()

    const renamed = await (await page.request.patch(`/api/lists/${created.id}`, {
        data: { name: `E2E 列表改名 ${suffix}` },
    })).json() as ListSummary
    expect(renamed.name).toBe(`E2E 列表改名 ${suffix}`)

    await page.request.delete(`/api/lists/${created.id}`)
    const afterDelete = await (await page.request.get('/api/lists')).json() as ListsResponse
    expect(afterDelete.lists.map((item) => item.id)).not.toContain(created.id)

    const restored = await (await page.request.post(`/api/lists/${created.id}/restore`)).json() as ListSummary
    expect(restored.id).toBe(created.id)

    const group = await (await page.request.post('/api/list-groups', {
        data: { name: `E2E 分组 ${suffix}` },
    })).json() as { id: string, name: string }
    const inGroup = await (await page.request.post('/api/lists', {
        data: { name: `E2E 分组列表 ${suffix}`, groupId: group.id },
    })).json() as ListSummary
    expect(inGroup.groupId).toBe(group.id)

    await page.request.delete(`/api/list-groups/${group.id}`)
    const afterGroupDelete = await (await page.request.get('/api/lists')).json() as ListsResponse
    expect(afterGroupDelete.groups.map((item) => item.id)).not.toContain(group.id)
    expect(afterGroupDelete.lists.find((item) => item.id === inGroup.id)?.groupId).toBeNull()

    await page.request.delete(`/api/lists/${inGroup.id}`)
    await page.request.delete(`/api/lists/${created.id}`)
})
