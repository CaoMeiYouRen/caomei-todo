import { afterEach, describe, expect, it, vi } from 'vitest'
import { logEvent } from '../../../server/utils/log'

afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
})

describe('结构化日志', () => {
    it('按 LOG_LEVEL 过滤并输出单行 JSON', () => {
        vi.stubEnv('LOG_LEVEL', 'info')
        const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

        logEvent('debug', 'test', '隐藏', { count: 1 })
        logEvent('info', 'http', 'GET /api/reminders/deliveries 200', { status: 200, durationMs: 12 })
        logEvent('warn', 'push', '投递失败', { delivered: 0 })

        expect(info).toHaveBeenCalledTimes(1)
        expect(warn).toHaveBeenCalledTimes(1)
        const entry = JSON.parse(String(info.mock.calls[0]?.[0])) as Record<string, unknown>
        expect(entry).toMatchObject({
            level: 'info',
            scope: 'http',
            message: 'GET /api/reminders/deliveries 200',
            status: 200,
            durationMs: 12,
        })
        expect(typeof entry.time).toBe('string')
    })

    it('error 级别输出到 console.error', () => {
        vi.stubEnv('LOG_LEVEL', 'error')
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)

        logEvent('warn', 'http', '跳过')
        logEvent('error', 'http', 'POST /api/reminders/test 500', { status: 500 })

        expect(info).not.toHaveBeenCalled()
        expect(error).toHaveBeenCalledTimes(1)
        const entry = JSON.parse(String(error.mock.calls[0]?.[0])) as Record<string, unknown>
        expect(entry).toMatchObject({ level: 'error', status: 500 })
    })
})
