import { describe, expect, it } from 'vitest'
import {
    acquireMicrosoftTodoAccessTokenByDeviceCode,
    normalizeMicrosoftTenant,
    pollMicrosoftDeviceCodeToken,
    requestMicrosoftDeviceCode,
} from '../../../shared/migration/microsoft-todo-auth'

const CLIENT_ID = '11111111-2222-4333-8444-555555555555'
const LOGIN_BASE = 'https://login.example.test'

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    })
}

function requestUrl(input: Parameters<typeof fetch>[0]): string {
    if (input instanceof URL) {
        return input.toString()
    }
    if (typeof input === 'string') {
        return input
    }
    return input.url
}

describe('Microsoft 设备码授权', () => {
    it('向 devicecode 端点提交 client_id 与最小只读 scope，且 prompt 不暴露 device_code', async () => {
        const calls: Array<{ url: string, init?: RequestInit }> = []
        const fetchImpl: typeof fetch = async (input, init) => {
            calls.push({ url: requestUrl(input), init })
            return jsonResponse({
                device_code: 'device-code-secret',
                user_code: 'ABCD-EFGH',
                verification_uri: 'https://login.example.test/device',
                expires_in: 600,
                interval: 5,
                message: '请使用代码 ABCD-EFGH 登录',
            })
        }
        const grant = await requestMicrosoftDeviceCode({
            clientId: CLIENT_ID,
            fetchImpl,
            baseUrl: LOGIN_BASE,
        })
        expect(calls).toHaveLength(1)
        expect(calls[0]?.url).toBe(`${LOGIN_BASE}/common/oauth2/v2.0/devicecode`)
        expect(calls[0]?.init?.method).toBe('POST')
        expect(new Headers(calls[0]?.init?.headers).get('content-type')).toBe('application/x-www-form-urlencoded')
        const body = new URLSearchParams(String(calls[0]?.init?.body))
        expect(body.get('client_id')).toBe(CLIENT_ID)
        expect(body.get('scope')).toBe('Tasks.Read')
        expect(grant.deviceCode).toBe('device-code-secret')
        expect(grant.prompt).toEqual({
            verificationUri: 'https://login.example.test/device',
            userCode: 'ABCD-EFGH',
            expiresInSeconds: 600,
            intervalSeconds: 5,
        })
        expect('deviceCode' in grant.prompt).toBe(false)
    })

    it('轮询处理 authorization_pending / slow_down 并仅返回内存 access token', async () => {
        let now = 0
        const sleeps: number[] = []
        let tokenCalls = 0
        const fetchImpl: typeof fetch = async (input, init) => {
            const url = requestUrl(input)
            if (url.endsWith('/devicecode')) {
                return jsonResponse({
                    device_code: 'device-code-secret',
                    user_code: 'ABCD-EFGH',
                    verification_uri: 'https://login.example.test/device',
                    expires_in: 600,
                    interval: 5,
                })
            }
            if (url.endsWith('/token')) {
                tokenCalls += 1
                expect(url).toBe(`${LOGIN_BASE}/consumers/oauth2/v2.0/token`)
                const body = new URLSearchParams(String(init?.body))
                expect(body.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:device_code')
                expect(body.get('client_id')).toBe(CLIENT_ID)
                expect(body.get('device_code')).toBe('device-code-secret')
                if (tokenCalls === 1) {
                    return jsonResponse({ error: 'authorization_pending' }, 400)
                }
                if (tokenCalls === 2) {
                    return jsonResponse({ error: 'slow_down' }, 400)
                }
                return jsonResponse({ access_token: 'access-token-secret', token_type: 'Bearer', scope: 'Tasks.Read' })
            }
            throw new Error(`unexpected url: ${url}`)
        }
        const prompts: unknown[] = []
        const token = await acquireMicrosoftTodoAccessTokenByDeviceCode({
            clientId: CLIENT_ID,
            tenant: 'consumers',
            fetchImpl,
            baseUrl: LOGIN_BASE,
            sleep: async (ms) => {
                sleeps.push(ms)
                now += ms
            },
            now: () => now,
            onDeviceCode: (prompt) => prompts.push(prompt),
        })
        expect(token).toBe('access-token-secret')
        expect(tokenCalls).toBe(3)
        expect(sleeps).toEqual([5000, 5000, 10000])
        expect(prompts).toHaveLength(1)
        expect(JSON.stringify(prompts)).not.toContain('device-code-secret')
    })

    it('处理过期、拒绝、无效设备码与未知错误，且错误信息不泄露响应正文', async () => {
        const makeFetch = (body: unknown, status = 400): typeof fetch => async () => jsonResponse(body, status)
        const baseOptions = {
            clientId: CLIENT_ID,
            deviceCode: 'device-code-secret',
            intervalSeconds: 1,
            expiresInSeconds: 30,
            fetchImpl: makeFetch({ error: 'expired_token' }),
            baseUrl: LOGIN_BASE,
            sleep: () => Promise.resolve(),
        }
        await expect(pollMicrosoftDeviceCodeToken(baseOptions)).rejects.toThrow(/过期/)
        await expect(pollMicrosoftDeviceCodeToken({
            ...baseOptions,
            fetchImpl: makeFetch({ error: 'authorization_declined' }),
        })).rejects.toThrow(/拒绝授权/)
        await expect(pollMicrosoftDeviceCodeToken({
            ...baseOptions,
            fetchImpl: makeFetch({ error: 'bad_verification_code' }),
        })).rejects.toThrow(/无效/)

        const unknown = pollMicrosoftDeviceCodeToken({
            ...baseOptions,
            fetchImpl: makeFetch({
                error: 'access_denied',
                error_description: 'sensitive-token-should-not-leak',
            }),
        })
        await expect(unknown).rejects.toThrow(/access_denied/)
        await expect(unknown).rejects.not.toThrow(/sensitive-token-should-not-leak/)

        let called = 0
        const timeoutFetch: typeof fetch = async () => {
            called += 1
            return jsonResponse({ access_token: 'never' })
        }
        let now = 0
        await expect(pollMicrosoftDeviceCodeToken({
            clientId: CLIENT_ID,
            deviceCode: 'device-code-secret',
            intervalSeconds: 5,
            expiresInSeconds: 1,
            fetchImpl: timeoutFetch,
            baseUrl: LOGIN_BASE,
            sleep: async (ms) => {
                now += ms
            },
            now: () => now,
        })).rejects.toThrow(/过期/)
        expect(called).toBe(0)
    })

    it('拒绝非法参数与非最小只读 scope', async () => {
        const mustNotCall: typeof fetch = async () => {
            throw new Error('fetch should not be called')
        }
        await expect(requestMicrosoftDeviceCode({ clientId: '  ', fetchImpl: mustNotCall })).rejects.toThrow(/client_id/)
        await expect(requestMicrosoftDeviceCode({
            clientId: CLIENT_ID,
            tenant: '../evil',
            fetchImpl: mustNotCall,
        })).rejects.toThrow(/MSTODO_TENANT/)
        await expect(requestMicrosoftDeviceCode({
            clientId: CLIENT_ID,
            scope: 'Tasks.Read Tasks.ReadWrite',
            fetchImpl: mustNotCall,
        })).rejects.toThrow(/Tasks\.Read/)
        await expect(requestMicrosoftDeviceCode({
            clientId: CLIENT_ID,
            baseUrl: 'http://login.example.test',
            fetchImpl: mustNotCall,
        })).rejects.toThrow(/HTTPS/)
        await expect(requestMicrosoftDeviceCode({
            clientId: CLIENT_ID,
            baseUrl: LOGIN_BASE,
            fetchImpl: async () => jsonResponse({
                device_code: 'd',
                user_code: 'u',
                verification_uri: 'http://login.example.test/device',
                expires_in: 60,
                interval: 5,
            }),
        })).rejects.toThrow(/HTTPS/)
        await expect(requestMicrosoftDeviceCode({
            clientId: CLIENT_ID,
            baseUrl: LOGIN_BASE,
            fetchImpl: async () => jsonResponse({
                device_code: 'd',
                user_code: 'u\ninjected',
                verification_uri: 'https://login.example.test/device',
                expires_in: 60,
                interval: 5,
            }),
        })).rejects.toThrow(/控制字符/)
        const timeoutFetch: typeof fetch = (_input, init) => new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
        })
        await expect(requestMicrosoftDeviceCode({
            clientId: CLIENT_ID,
            baseUrl: LOGIN_BASE,
            fetchImpl: timeoutFetch,
            requestTimeoutMs: 10,
        })).rejects.toThrow(/超时/)
        expect(normalizeMicrosoftTenant()).toBe('common')
        expect(normalizeMicrosoftTenant('CONSUMERS')).toBe('consumers')
        await expect(requestMicrosoftDeviceCode({
            clientId: CLIENT_ID,
            scope: 'Tasks.Read offline_access',
            fetchImpl: async (_input, init) => {
                const body = new URLSearchParams(String(init?.body))
                expect(body.get('scope')).toBe('Tasks.Read offline_access')
                return jsonResponse({
                    device_code: 'd',
                    user_code: 'u',
                    verification_uri: 'https://login.example.test/device',
                    expires_in: 60,
                    interval: 5,
                })
            },
            baseUrl: LOGIN_BASE,
        })).resolves.toMatchObject({ deviceCode: 'd' })
    })
})
