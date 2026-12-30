import { describe, expect, it } from 'vitest'
import { isListNavActive, isMainNavActive } from '../../../shared/utils/navigation'

describe('侧边栏激活态判定', () => {
    it('自定义列表页只激活对应列表，不激活列表管理', () => {
        expect(isMainNavActive('/lists', '/lists/list-1')).toBe(false)
        expect(isMainNavActive('/lists', '/lists/list-1/tasks')).toBe(false)
        expect(isListNavActive('/lists/list-1', 'list-1')).toBe(true)
        expect(isListNavActive('/lists/list-1', 'list-2')).toBe(false)
        expect(isListNavActive('/lists', 'list-1')).toBe(false)
        expect(isListNavActive('/tasks/list-1', 'list-1')).toBe(false)
    })

    it('列表管理页只激活列表管理，不激活自定义列表与智能清单', () => {
        expect(isMainNavActive('/lists', '/lists')).toBe(true)
        expect(isMainNavActive('/lists', '/lists/')).toBe(true)
        expect(isMainNavActive('/smart/all', '/lists')).toBe(false)
        expect(isMainNavActive('/', '/lists')).toBe(false)
        expect(isListNavActive('/lists', '')).toBe(false)
    })

    it('全部任务页只激活全部任务，不激活列表管理或其他智能清单', () => {
        expect(isMainNavActive('/smart/all', '/smart/all')).toBe(true)
        expect(isMainNavActive('/lists', '/smart/all')).toBe(false)
        expect(isMainNavActive('/smart/important', '/smart/all')).toBe(false)
        expect(isMainNavActive('/search', '/smart/all')).toBe(false)
    })

    it('首页、搜索、日历、AI 验收等入口按路径边界匹配', () => {
        expect(isMainNavActive('/', '/')).toBe(true)
        expect(isMainNavActive('/', '/smart/all')).toBe(false)
        expect(isMainNavActive('/search', '/search')).toBe(true)
        expect(isMainNavActive('/search', '/search?q=任务')).toBe(true)
        expect(isMainNavActive('/search', '/searching')).toBe(false)
        expect(isMainNavActive('/calendar', '/calendar')).toBe(true)
        expect(isMainNavActive('/ai/review', '/ai/review')).toBe(true)
        expect(isMainNavActive('/ai/review', '/ai/reviewing')).toBe(false)
        expect(isMainNavActive('/lists', '/lists-other')).toBe(false)
    })
})
