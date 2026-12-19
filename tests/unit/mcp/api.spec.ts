import { describe, expect, it } from 'vitest'
import { HttpTodoApi } from '../../../packages/mcp-server/src/api'

describe('HttpTodoApi', () => {
    it('拼接 REST 地址时去掉 baseUrl 末尾斜杠', async () => {
        const calls: Array<{ url: URL, init: RequestInit | undefined }> = []
        const fetchImpl: typeof fetch = async (input, init) => {
            const url = input instanceof URL ? input : new URL(typeof input === 'string' ? input : input.url)
            calls.push({ url, init })
            return new Response(JSON.stringify({ lists: [] }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            })
        }
        const api = new HttpTodoApi({ baseUrl: 'https://todo.example.test///', token: 'token-1', fetchImpl })
        await api.listsOverview()
        expect(calls).toHaveLength(1)
        expect(calls[0]?.url.toString()).toBe('https://todo.example.test/api/agent/lists/overview')
        expect(calls[0]?.init?.headers).toEqual({
            Authorization: 'Bearer token-1',
            Accept: 'application/json',
        })
    })

    it('大量尾斜杠 baseUrl 仍能正常请求', async () => {
        const fetchImpl: typeof fetch = async () => new Response(JSON.stringify({ lists: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
        })
        const api = new HttpTodoApi({
            baseUrl: `https://todo.example.test${'/'.repeat(10_000)}`,
            token: 'token-1',
            fetchImpl,
        })
        await expect(api.listsOverview()).resolves.toEqual({ lists: [] })
    })
})
