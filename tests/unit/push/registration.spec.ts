import { describe, expect, it } from 'vitest'
import { isPushRegistration, PUSH_SCOPE, PUSH_WORKER_PATH } from '../../../shared/push/registration'

describe('推送 Service Worker registration 识别', () => {
    it('只接受 scope 为 /push/ 的独立推送 worker', () => {
        expect(isPushRegistration({ scope: 'https://todo.example.com/push/' })).toBe(true)
        expect(isPushRegistration({ scope: 'http://127.0.0.1:3000/push/' })).toBe(true)
    })

    it('拒绝主 PWA 根 scope，避免把订阅绑定到无 push 监听的 Workbox worker', () => {
        expect(isPushRegistration({ scope: 'https://todo.example.com/' })).toBe(false)
        expect(isPushRegistration({ scope: 'https://todo.example.com/push' })).toBe(false)
        expect(isPushRegistration({ scope: 'https://todo.example.com/other/push/' })).toBe(false)
    })

    it('缺失或非法 scope 视为不匹配', () => {
        expect(isPushRegistration(null)).toBe(false)
        expect(isPushRegistration(undefined)).toBe(false)
        expect(isPushRegistration({ scope: 'not-a-url' })).toBe(false)
    })

    it('路径常量与文档约定一致', () => {
        expect(PUSH_WORKER_PATH).toBe('/push-worker.js')
        expect(PUSH_SCOPE).toBe('/push/')
    })
})
