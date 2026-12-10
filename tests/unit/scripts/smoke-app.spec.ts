import { describe, expect, it } from 'vitest'
import { createSmokeEnv, parseSmokeArgs, tailOutput } from '../../../scripts/smoke-app.mjs'

describe('应用冒烟脚本', () => {
    it('默认端口与超时', () => {
        expect(parseSmokeArgs([])).toEqual({ port: 3210, timeoutMs: 90_000 })
    })

    it('接受显式端口与超时', () => {
        expect(parseSmokeArgs(['--port', '3301', '--timeout', '5000'])).toEqual({ port: 3301, timeoutMs: 5000 })
    })

    it('拒绝非法端口与未知参数', () => {
        expect(() => parseSmokeArgs(['--port', '0'])).toThrow(/--port/)
        expect(() => parseSmokeArgs(['--port', 'abc'])).toThrow(/--port/)
        expect(() => parseSmokeArgs(['--timeout', '-1'])).toThrow(/--timeout/)
        expect(() => parseSmokeArgs(['--watch'])).toThrow(/未知参数/)
    })

    it('环境变量指向独立数据目录并关闭注册', () => {
        const env = createSmokeEnv({ dataDir: '/tmp/smoke-dir', port: 3210, baseEnv: {} })
        expect(env.DATABASE_URL).toBe('sqlite:///tmp/smoke-dir/smoke.sqlite')
        expect(env.PORT).toBe('3210')
        expect(env.APP_URL).toBe('http://127.0.0.1:3210')
        expect(env.ALLOW_REGISTRATION).toBe('false')
        expect(env.NODE_ENV).toBe('production')
        expect(env.ATTACHMENTS_DIR).toBe('/tmp/smoke-dir/attachments')
    })

    it('日志只保留尾部', () => {
        const text = Array.from({ length: 100 }, (_, index) => `line-${index}`).join('\n')
        const tail = tailOutput(text, 5)
        expect(tail.split('\n')).toEqual(['line-95', 'line-96', 'line-97', 'line-98', 'line-99'])
        expect(tailOutput('', 5)).toBe('')
    })
})
