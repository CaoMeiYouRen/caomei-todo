import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const PASSWORD = 'sharing-test-password'

interface ListSummary {
    id: string
}

interface TaskSummary {
    id: string
}

interface MemberDto {
    userId: string
    email: string | null
}

async function signUp(context: BrowserContext, email: string): Promise<void> {
    const response = await context.request.post('/api/auth/sign-up/email', {
        data: { email, password: PASSWORD, name: email.split('@')[0] },
    })
    expect(response.ok(), await response.text()).toBeTruthy()
}

async function enqueueExtraOps(page: Page, listId: string, count: number): Promise<void> {
    await page.evaluate(async ({ id, total }) => {
        await new Promise<void>((resolve, reject) => {
            const open = indexedDB.open('caomei-todo')
            open.onerror = () => reject(open.error)
            open.onsuccess = () => {
                const db = open.result
                const tx = db.transaction('outbox', 'readwrite')
                const store = tx.objectStore('outbox')
                const now = new Date().toISOString()
                for (let index = 0; index < total; index += 1) {
                    store.put({
                        opId: `extra-${id}-${index}`,
                        entity: 'task',
                        action: 'update',
                        entityId: `extra-task-${id}-${index}`,
                        listId: id,
                        baseVersion: 0,
                        payload: { title: `额外 ${index}` },
                        createdAt: now,
                    })
                }
                tx.oncomplete = () => resolve()
                tx.onerror = () => reject(tx.error)
            }
        })
    }, { id: listId, total: count })
}

async function outboxCountForList(page: Page, listId: string): Promise<number> {
    return await page.evaluate(async (id) => await new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('caomei-todo')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
            const db = open.result
            const request = db.transaction('outbox', 'readonly').objectStore('outbox').getAll()
            request.onsuccess = () => {
                const rows = request.result as Array<{ listId?: string }>
                resolve(rows.filter((row) => row.listId === id).length)
            }
            request.onerror = () => reject(request.error)
        }
    }), listId)
}

test('被移除成员离线写被拒后可一键返回列表并清空该列表队列', async ({ browser }) => {
    test.setTimeout(180_000)
    const owner = await browser.newContext()
    const member = await browser.newContext()
    const stamp = Date.now()
    await signUp(owner, `owner-${stamp}@reject.test`)
    await signUp(member, `member-${stamp}@reject.test`)

    const list = await (await owner.request.post('/api/lists', { data: { name: '离线拒绝' } })).json() as ListSummary
    const task = await (await owner.request.post(`/api/lists/${list.id}/tasks`, { data: { title: '离线任务' } })).json() as TaskSummary
    const invite = await (await owner.request.post(`/api/lists/${list.id}/invites`, { data: { role: 'editor' } })).json() as { code: string }
    expect((await member.request.post('/api/list-invites/redeem', { data: { code: invite.code } })).ok()).toBeTruthy()

    const page = await member.newPage()
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`/lists/${list.id}`)
    await page.waitForLoadState('networkidle')
    // 等待首次快照写入离线镜像。
    await page.waitForTimeout(800)

    await member.setOffline(true)
    await page.locator('.task-item').filter({ hasText: '离线任务' }).getByRole('button', { name: '完成任务' }).click()
    await expect.poll(() => outboxCountForList(page, list.id)).toBeGreaterThan(0)
    // 超过单批 100 条，验证多批 flush 后仍能按列表清空剩余队列。
    await enqueueExtraOps(page, list.id, 100)

    const members = await (await owner.request.get(`/api/lists/${list.id}/members`)).json() as MemberDto[]
    const memberRow = members.find((item) => item.email === `member-${stamp}@reject.test`)
    expect(memberRow).toBeTruthy()
    expect((await owner.request.delete(`/api/lists/${list.id}/members/${memberRow!.userId}`)).ok()).toBeTruthy()

    await member.setOffline(false)
    await expect(page.getByRole('button', { name: '返回列表' })).toBeVisible({ timeout: 40_000 })
    // 冻结网络，确保归零只能来自按钮的本地清理，而不是后台下一批 flush。
    await member.setOffline(true)
    await page.waitForTimeout(500)
    // 冻结后再补条目，确保归零只能由按钮清理产生。
    await enqueueExtraOps(page, list.id, 2)
    await enqueueExtraOps(page, 'other-list', 1)
    expect(await outboxCountForList(page, list.id)).toBeGreaterThan(0)
    expect(await outboxCountForList(page, 'other-list')).toBe(1)
    await expect(page).toHaveURL(new RegExp(`/lists/${list.id}$`))

    await page.getByRole('button', { name: '返回列表' }).click()
    await expect(page).toHaveURL(/\/lists$/, { timeout: 10_000 })
    expect(await outboxCountForList(page, list.id)).toBe(0)
    expect(await outboxCountForList(page, 'other-list')).toBe(1)
    // 被移除的列表不应继续留在列表页。
    await expect(page.getByText('离线拒绝')).toHaveCount(0)
    expect(task.id).toBeTruthy()

    await owner.close()
    await member.close()
})
