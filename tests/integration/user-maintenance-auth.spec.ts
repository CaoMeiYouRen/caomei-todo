import { join } from 'node:path'
import Database from 'better-sqlite3'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { runUserMaintenanceCli } from '../../scripts/user-maintenance'
import { readCookies, startIntegrationServer, type IntegrationServer } from './helpers/boot'

const PORT = 3231
const email = 'maintenance@example.com'
const password = 'maintenance-password-1234'

let server: IntegrationServer
let baseUrl = ''
let databasePath = ''
let cookie = ''
let listId = ''
let taskId = ''

function captureIo() {
    const logs: string[] = []
    const errors: string[] = []
    return {
        io: {
            log: (message: string) => logs.push(message),
            error: (message: string) => errors.push(message),
        },
        logs,
        errors,
        allOutput: () => [...logs, ...errors].join('\n'),
    }
}

function url(path: string): string {
    return `${baseUrl}${path}`
}

function request(path: string, init: RequestInit = {}, cookieValue = cookie): Promise<Response> {
    return fetch(url(path), {
        ...init,
        headers: {
            'content-type': 'application/json',
            ...(cookieValue ? { cookie: cookieValue } : {}),
            ...init.headers,
        },
    })
}

async function signIn(candidatePassword = password): Promise<Response> {
    return fetch(url('/api/auth/sign-in/email'), {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: baseUrl },
        body: JSON.stringify({ email, password: candidatePassword }),
    })
}

async function runCli(args: string[], options: { readStdin?: () => Promise<string> } = {}) {
    const capture = captureIo()
    const code = await runUserMaintenanceCli(
        ['--database', databasePath, ...args],
        capture.io,
        {},
        { now: new Date(), ...options },
    )
    return { ...capture, code }
}

beforeAll(async () => {
    server = await startIntegrationServer({ port: PORT })
    baseUrl = server.baseUrl
    databasePath = join(server.dataDir, 'integration.sqlite')

    const signUp = await request('/api/auth/sign-up/email', {
        method: 'POST',
        headers: { origin: baseUrl },
        body: JSON.stringify({ email, password, name: 'Maintenance User' }),
    }, '')
    expect([200, 201]).toContain(signUp.status)
    cookie = readCookies(signUp)
    expect(cookie).not.toBe('')

    const listsResponse = await request('/api/lists')
    expect(listsResponse.status).toBe(200)
    const listsBody = await listsResponse.json() as { lists: Array<{ id: string }> }
    listId = listsBody.lists[0]!.id
    const taskResponse = await request(`/api/lists/${listId}/tasks`, {
        method: 'POST',
        body: JSON.stringify({ title: '维护期间保留任务', importance: 1 }),
    })
    expect(taskResponse.status).toBe(201)
    taskId = (await taskResponse.json() as { id: string }).id
})

afterAll(async () => {
    if (server) {
        await server.stop()
    }
})

describe('维护者 CLI 与真实 better-auth 会话联动', () => {
    it('禁用用户后旧会话 401、登录失败；dry-run 启用不写库；启用后可重新登录且任务保留', async () => {
        const disable = await runCli(['disable', '--user', email, '--apply', '--confirm', email, '--json'])
        expect(disable.code).toBe(0)
        expect(disable.errors).toEqual([])
        const disabledResult = JSON.parse(disable.logs.join('\n')).mutation as {
            applied: boolean
            after: { disabled: boolean }
            sessionsRevoked: number
        }
        expect(disabledResult.applied).toBe(true)
        expect(disabledResult.after.disabled).toBe(true)
        expect(disabledResult.sessionsRevoked).toBeGreaterThan(0)

        const oldSession = await request('/api/lists')
        expect(oldSession.status).toBe(401)
        const blockedLogin = await signIn()
        expect(blockedLogin.ok).toBe(false)
        expect([401, 403]).toContain(blockedLogin.status)

        const previewEnable = await runCli(['enable', '--user', email, '--json'])
        expect(previewEnable.code).toBe(0)
        expect(JSON.parse(previewEnable.logs.join('\n')).mutation).toMatchObject({ applied: false, after: { disabled: false } })
        expect((await signIn()).ok).toBe(false)

        const enable = await runCli(['enable', '--user', email, '--apply', '--confirm', email, '--json'])
        expect(enable.code).toBe(0)
        expect(JSON.parse(enable.logs.join('\n')).mutation).toMatchObject({ applied: true, after: { disabled: false } })

        expect((await request('/api/lists')).status).toBe(401)
        const enabledLogin = await signIn()
        expect(enabledLogin.ok).toBe(true)
        const newCookie = readCookies(enabledLogin)
        expect(newCookie).not.toBe('')
        cookie = newCookie
        const lists = await request('/api/lists')
        expect(lists.status).toBe(200)
        expect((await lists.json() as { lists: Array<{ id: string }> }).lists.some((list) => list.id === listId)).toBe(true)

        const db = new Database(databasePath, { readonly: true })
        try {
            const task = db.prepare('SELECT "id" AS id FROM "tasks" WHERE "id" = ?').get(taskId) as { id: string } | undefined
            expect(task?.id).toBe(taskId)
        } finally {
            db.close()
        }
    })

    it('撤销会话后既有 cookie 失效，重新登录可用', async () => {
        const revoke = await runCli(['revoke-sessions', '--user', email, '--apply', '--confirm', email, '--json'])
        expect(revoke.code).toBe(0)
        expect(JSON.parse(revoke.logs.join('\n')).mutation).toMatchObject({ applied: true, sessionsRevoked: 1 })

        expect((await request('/api/lists')).status).toBe(401)
        const login = await signIn()
        expect(login.ok).toBe(true)
        cookie = readCookies(login)
        expect((await request('/api/lists')).status).toBe(200)
    })

    it('保留 session 行但 user.disabled=1 时受保护 API 仍返回 401', async () => {
        const db = new Database(databasePath)
        db.prepare('UPDATE "user" SET "disabled" = 1 WHERE "email" = ?').run(email)
        db.close()
        try {
            expect((await request('/api/lists')).status).toBe(401)
            const session = await request('/api/auth/get-session')
            expect(session.status).toBe(200)
            expect((await session.json() as { user?: { disabled?: boolean } }).user?.disabled).toBe(true)
        } finally {
            const restore = new Database(databasePath)
            restore.prepare('UPDATE "user" SET "disabled" = 0 WHERE "email" = ?').run(email)
            restore.close()
        }
        expect((await request('/api/lists')).status).toBe(200)
    })

    it('重置密码后旧会话与旧密码失效，新密码可登录且不泄露密码', async () => {
        const newPassword = 'new-password-5678'
        const reset = await runCli(
            ['reset-password', '--user', email, '--password-stdin', '--apply', '--confirm', email, '--json'],
            { readStdin: async () => newPassword },
        )
        expect(reset.code).toBe(0)
        expect(reset.errors).toEqual([])
        expect(JSON.parse(reset.logs.join('\n')).mutation).toMatchObject({
            action: 'reset-password',
            applied: true,
            changed: true,
            confirmedBy: 'email',
            credentialAccount: 'updated',
        })
        expect(reset.allOutput()).not.toContain(newPassword)
        expect(reset.allOutput()).not.toContain(password)

        expect((await request('/api/lists')).status).toBe(401)
        expect((await signIn(password)).ok).toBe(false)
        const login = await signIn(newPassword)
        expect(login.ok).toBe(true)
        cookie = readCookies(login)
        expect((await request('/api/lists')).status).toBe(200)
    })
})
