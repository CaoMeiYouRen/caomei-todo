import { describe, expect, it } from 'vitest'
import {
    DEFAULT_TASK_RETURN_PATH,
    normalizeInternalPath,
    normalizeTaskReturnPath,
    shouldUseHistoryBack,
    sourcePathFromFullPath,
    taskCreateLocation,
    taskDetailLocation,
} from '../../../shared/navigation/return'

describe('任务来源返回路径规范化', () => {
    it('保留站内来源页面及其筛选 query/hash', () => {
        expect(normalizeTaskReturnPath('/')).toBe('/')
        expect(normalizeTaskReturnPath('/smart/my-day')).toBe('/smart/my-day')
        expect(normalizeTaskReturnPath('/search?q=%E8%AE%A1%E5%88%92&includeCompleted=true')).toBe('/search?q=%E8%AE%A1%E5%88%92&includeCompleted=true')
        expect(normalizeTaskReturnPath('/lists/list-1?tag=tag-2#top')).toBe('/lists/list-1?tag=tag-2#top')
    })

    it('拒绝外链、协议相对地址、任务内部路由、认证页与离线页', () => {
        for (const value of [
            undefined,
            null,
            '',
            'https://evil.example/search',
            '//evil.example/path',
            '/\\evil.example',
            '/x/..//evil.com',
            '/x/..//tasks/new',
            '/a/../..//offline',
            '/.//login',
            '/tasks/123',
            '/tasks/new',
            '/login',
            '/register?x=1',
            '/offline',
        ]) {
            expect(normalizeTaskReturnPath(value), String(value)).toBe(DEFAULT_TASK_RETURN_PATH)
        }
        expect(normalizeTaskReturnPath('/tasks', '/search')).toBe('/search')
        expect(normalizeInternalPath('/x/..//search?q=1')).toBe('')
    })

    it('来源页 fullPath 去掉桌面详情 task query，但保留列表筛选', () => {
        expect(sourcePathFromFullPath('/lists/list-1?task=task-1&tag=tag-2')).toBe('/lists/list-1?tag=tag-2')
        expect(sourcePathFromFullPath('/search?q=abc&includeCompleted=true')).toBe('/search?q=abc&includeCompleted=true')
        expect(normalizeInternalPath('https://evil.example/x')).toBe('')
    })

    it('构造详情与完整创建地址时携带来源、列表与智能清单默认值', () => {
        const detail = taskDetailLocation('task-1', '/smart/planned?foo=1')
        expect(detail).toEqual({ path: '/tasks/task-1', query: { from: '/smart/planned?foo=1' } })
        expect(taskDetailLocation('task-1', '/tasks/other').query.from).toBe('/lists')

        const create = taskCreateLocation({
            returnTo: '/smart/my-day',
            listId: 'list-1',
            myDayOn: '2026-12-23',
            dueAt: '2026-12-23T16:00:00.000Z',
            dueTz: 'Asia/Shanghai',
            importance: 1,
        })
        expect(create).toEqual({
            path: '/tasks/new',
            query: {
                from: '/smart/my-day',
                list: 'list-1',
                myDayOn: '2026-12-23',
                dueAt: '2026-12-23T16:00:00.000Z',
                dueTz: 'Asia/Shanghai',
                importance: '1',
            },
        })
        expect(taskCreateLocation({ returnTo: '/lists', importance: 0 })).toEqual({
            path: '/tasks/new',
            query: { from: '/lists' },
        })
    })

    it('仅当浏览器上一条历史就是来源页时使用 history.back，否则 replace 防循环', () => {
        expect(shouldUseHistoryBack('/search?q=abc', '/search?q=abc')).toBe(true)
        expect(shouldUseHistoryBack('/lists/list-1?tag=tag-2', '/lists/list-1?tag=tag-2')).toBe(true)
        expect(shouldUseHistoryBack('/lists', '/search?q=abc')).toBe(false)
        expect(shouldUseHistoryBack(null, '/search?q=abc')).toBe(false)
        expect(shouldUseHistoryBack('https://evil.example/', '/search?q=abc')).toBe(false)
    })
})
