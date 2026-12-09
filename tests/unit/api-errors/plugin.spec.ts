import { beforeAll, describe, expect, it } from 'vitest'

type HookHandler = (error: Record<string, unknown>, context: { event: Record<string, unknown> }) => void
let handler: HookHandler

beforeAll(async () => {
    ;(globalThis as Record<string, unknown>).defineNitroPlugin = (fn: unknown) => fn
    const module = await import('../../../server/plugins/api-errors')
    const plugin = module.default as unknown as (app: unknown) => void
    plugin({
        hooks: {
            hook: (name: string, fn: HookHandler) => {
                if (name === 'error') {
                    handler = fn
                }
            },
        },
    })
})

function eventWithLocale(locale: string): { event: Record<string, unknown> } {
    return {
        event: {
            path: '/api/lists',
            node: { req: { headers: { cookie: `caomei-todo-locale=${locale}` } } },
        },
    }
}

describe('API 错误插件', () => {
    it('保留服务层已有 code，并把英文写回 message / statusMessage', () => {
        const error = { statusCode: 400, statusMessage: '邀请码无效', message: '邀请码无效', data: { code: 'invite_invalid' } } as Record<string, unknown>
        handler(error, eventWithLocale('en-US'))
        expect((error.data as { code: string }).code).toBe('invite_invalid')
        expect(error.statusMessage).not.toMatch(/[\u4e00-\u9fff]/)
        expect(error.message).toBe('Invalid invite code')
    })

    it('既有 code 与映射不同时仍保留既有 code', () => {
        const error = { statusCode: 400, statusMessage: '该列表的未使用邀请码过多，请先撤销旧邀请', message: '该列表的未使用邀请码过多，请先撤销旧邀请', data: { code: 'invite_limit' } } as Record<string, unknown>
        handler(error, eventWithLocale('en-US'))
        expect((error.data as { code: string }).code).toBe('invite_limit')
        expect(error.message).not.toMatch(/[\u4e00-\u9fff]/)
    })

    it('缺失 code 时补稳定 code；未知中文按状态码回退', () => {
        const error = { statusCode: 403, statusMessage: '未知的中文错误', message: '未知的中文错误' } as Record<string, unknown>
        handler(error, eventWithLocale('en-US'))
        expect((error.data as { code: string }).code).toBe('forbidden')
        expect(error.message).toBe('You do not have permission to do that')
    })

    it('zh-CN 不改写中文文案', () => {
        const error = { statusCode: 400, statusMessage: '邀请码无效', message: '邀请码无效', data: { code: 'invite_invalid' } } as Record<string, unknown>
        handler(error, eventWithLocale('zh-CN'))
        expect(error.statusMessage).toBe('邀请码无效')
        expect((error.data as { code: string }).code).toBe('invite_invalid')
    })

    it('非 /api/ 请求不处理', () => {
        const error = { statusCode: 400, statusMessage: '邀请码无效', message: '邀请码无效' } as Record<string, unknown>
        handler(error, { event: { path: '/lists', node: { req: { headers: {} } } } })
        expect(error.data).toBeUndefined()
    })
})
