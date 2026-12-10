import { describe, expect, it } from 'vitest'
import { assertSafeResetPath, resolveDatabasePath } from '../../../scripts/reset-e2e-db.mjs'

describe('E2E 数据库重置安全', () => {
    it('只接受 sqlite URL，内存库返回 null', () => {
        expect(resolveDatabasePath('sqlite://./data/caomei-todo-e2e.sqlite')).toContain('caomei-todo-e2e.sqlite')
        expect(resolveDatabasePath('sqlite://:memory:')).toBeNull()
        expect(() => resolveDatabasePath('postgres://x')).toThrow()
    })

    it('允许测试库，拒绝开发库', () => {
        expect(() => assertSafeResetPath('/app/data/caomei-todo-e2e.sqlite')).not.toThrow()
        expect(() => assertSafeResetPath('/app/data/caomei-todo-sharing.sqlite')).not.toThrow()
        expect(() => assertSafeResetPath('/app/data/caomei-todo.sqlite')).toThrow(/拒绝删除非测试数据库/)
        expect(() => assertSafeResetPath('/app/data/app.sqlite')).toThrow()
    })
})
