import { describe, expect, it } from 'vitest'
import { isRecoverableRejection, outboxEntryListId, recoverableListIds } from '../../../lib/offline-rejection'
import { createSerialRunner } from '../../../lib/serial-runner'

describe('离线拒绝引导范围', () => {
    it('列表仍可见时 403 / 404 都不触发整列表清理', () => {
        expect(isRecoverableRejection({ listId: 'a', code: 'forbidden' }, new Set(['a']))).toBe(false)
        expect(isRecoverableRejection({ listId: 'a', code: 'not_found' }, new Set(['a']))).toBe(false)
    })

    it('列表已不可见时 403 / 404 可恢复', () => {
        expect(isRecoverableRejection({ listId: 'a', code: 'forbidden' }, new Set())).toBe(true)
        expect(isRecoverableRejection({ listId: 'a', code: 'not_found' }, new Set())).toBe(true)
    })

    it('参数无效、其他与无列表 ID 不触发跳转', () => {
        expect(isRecoverableRejection({ listId: 'a', code: 'invalid' }, new Set())).toBe(false)
        expect(isRecoverableRejection({ listId: 'a', code: 'other' }, new Set())).toBe(false)
        expect(isRecoverableRejection({ listId: null, code: 'not_found' }, new Set())).toBe(false)
    })

    it('按列表去重且保留不可恢复项', () => {
        const ids = recoverableListIds([
            { listId: 'a', code: 'forbidden' },
            { listId: 'a', code: 'not_found' },
            { listId: 'b', code: 'not_found' },
            { listId: 'c', code: 'invalid' },
            { listId: 'd', code: 'forbidden' },
        ], new Set(['b', 'd']))
        expect(ids).toEqual(['a'])
    })
})

describe('旧队列 listId 兼容', () => {
    it('优先使用条目自身的 listId', () => {
        expect(outboxEntryListId({ listId: 'a', payload: { listId: 'b' } })).toBe('a')
    })

    it('旧队列条目从 payload 里取列表', () => {
        expect(outboxEntryListId({ listId: null, payload: { listId: 'legacy' } })).toBe('legacy')
        expect(outboxEntryListId({ payload: { listId: 'legacy' } })).toBe('legacy')
    })

    it('都取不到时返回 null，调用方不得据此丢队列', () => {
        expect(outboxEntryListId({ listId: null, payload: {} })).toBeNull()
        expect(outboxEntryListId({ listId: '', payload: { listId: 42 } })).toBeNull()
        expect(outboxEntryListId({})).toBeNull()
    })
})

describe('串行执行器', () => {
    it('按提交顺序执行，前一个失败不阻断后续', async () => {
        const run = createSerialRunner()
        const order: string[] = []
        const first = run(async () => {
            await Promise.resolve()
            order.push('first')
            throw new Error('boom')
        })
        const second = run(async () => {
            order.push('second')
            return 'ok'
        })
        await expect(first).rejects.toThrow('boom')
        await expect(second).resolves.toBe('ok')
        expect(order).toEqual(['first', 'second'])
    })

    it('并发提交仍串行（同一时刻只有一个任务在跑）', async () => {
        const run = createSerialRunner()
        let active = 0
        let maxActive = 0
        await Promise.all([0, 1, 2, 3].map(() => run(async () => {
            active += 1
            maxActive = Math.max(maxActive, active)
            await new Promise((done) => setTimeout(done, 1))
            active -= 1
        })))
        expect(maxActive).toBe(1)
    })
})
