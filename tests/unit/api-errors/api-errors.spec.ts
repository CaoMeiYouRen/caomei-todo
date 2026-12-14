import { describe, expect, it } from 'vitest'
import { fallbackApiError, translateApiError } from '../../../shared/api-errors'

describe('API 错误本地化', () => {
    it('已知消息返回稳定 code 与英文', () => {
        expect(translateApiError('请先登录')).toEqual({ code: 'unauthorized', en: 'Please sign in' })
        expect(translateApiError('列表不存在')).toEqual({ code: 'list_not_found', en: 'List not found' })
    })

    it('个人中心错误返回稳定 code 与英文', () => {
        expect(translateApiError('昵称不能超过 50 个字符')).toEqual({ code: 'profile_name_too_long', en: 'Display name must be at most 50 characters' })
        expect(translateApiError('头像不能超过 2MB')).toEqual({ code: 'avatar_too_large', en: 'Avatar must be at most 2MB' })
        expect(translateApiError('仅支持 JPEG / PNG / WebP 头像')).toEqual({ code: 'unsupported_avatar_type', en: 'Only JPEG / PNG / WebP avatars are supported' })
    })

    it('动态模板保留占位值', () => {
        expect(translateApiError('agent 缺少 write 权限')).toEqual({ code: 'agent_forbidden', en: 'Agent lacks write permission' })
    })

    it('未知消息返回 null，按状态码回退通用英文', () => {
        expect(translateApiError('完全未知的错误')).toBeNull()
        expect(fallbackApiError(400).en).toBe('Invalid request parameters')
        expect(fallbackApiError(403).code).toBe('forbidden')
        expect(fallbackApiError(500).code).toBe('request_failed')
    })
})
