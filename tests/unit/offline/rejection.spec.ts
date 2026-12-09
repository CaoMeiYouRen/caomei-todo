import { describe, expect, it } from 'vitest'
import { isRecoverableRejection, recoverableListIds } from '../../../lib/offline-rejection'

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
