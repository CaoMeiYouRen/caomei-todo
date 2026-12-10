import { beforeAll, describe, expect, it } from 'vitest'
import { readCookies } from './helpers/boot'

const baseUrl = process.env.INTEGRATION_BASE_URL ?? ''
const account = {
    email: 'integration@example.com',
    password: 'integration-password-0123456789',
    name: 'Integration',
}

let cookie = ''

function url(path: string): string {
    return `${baseUrl}${path}`
}

function request(path: string, init: RequestInit = {}): Promise<Response> {
    return fetch(url(path), {
        ...init,
        headers: {
            'content-type': 'application/json',
            ...(cookie ? { cookie } : {}),
            ...init.headers,
        },
    })
}

/**
 * 真实会话 + 真实写入：首用户注册 → 建列表 → 建任务 → 读回 → 日历。
 */
describe('会话与任务写入', () => {
    beforeAll(async () => {
        const response = await request('/api/auth/sign-up/email', {
            method: 'POST',
            headers: { origin: baseUrl },
            body: JSON.stringify(account),
        })
        expect([200, 201]).toContain(response.status)
        cookie = readCookies(response)
        expect(cookie).not.toBe('')
    })

    it('登录后可读取默认列表', async () => {
        const response = await request('/api/lists')
        expect(response.status).toBe(200)
        const body = await response.json() as { groups: unknown[], lists: Array<{ id: string, name: string }> }
        expect(body.groups).toEqual([])
        expect(body.lists.length).toBeGreaterThan(0)
        expect(body.lists[0]!.name).toBe('任务')
    })

    it('创建列表与任务并读回', async () => {
        const listResponse = await request('/api/lists', { method: 'POST', body: JSON.stringify({ name: '集成层列表' }) })
        expect([200, 201]).toContain(listResponse.status)
        const list = await listResponse.json() as { id: string, name: string }
        expect(list.name).toBe('集成层列表')

        const taskResponse = await request(`/api/lists/${list.id}/tasks`, {
            method: 'POST',
            body: JSON.stringify({ title: '集成层任务', importance: 1 }),
        })
        expect(taskResponse.status).toBe(201)
        const task = await taskResponse.json() as { id: string, title: string, listId: string }
        expect(task.title).toBe('集成层任务')
        expect(task.listId).toBe(list.id)

        const readBack = await request(`/api/tasks/${task.id}`)
        expect(readBack.status).toBe(200)
        expect((await readBack.json() as { title: string }).title).toBe('集成层任务')
    })

    it('日历与导出接口可读取新任务', async () => {
        const from = encodeURIComponent(new Date(Date.now() - 86_400_000).toISOString())
        const to = encodeURIComponent(new Date(Date.now() + 86_400_000).toISOString())
        const calendar = await request(`/api/calendar?from=${from}&to=${to}`)
        expect(calendar.status).toBe(200)

        const ics = await request('/api/export/ics')
        expect(ics.status).toBe(200)
        expect(await ics.text()).toContain('集成层任务')
    })

    it('非法任务负载返回 400', async () => {
        const lists = await request('/api/lists')
        const { lists: items } = await lists.json() as { lists: Array<{ id: string }> }
        const response = await request(`/api/lists/${items[0]!.id}/tasks`, { method: 'POST', body: JSON.stringify({ title: '' }) })
        expect(response.status).toBe(400)
    })
})
