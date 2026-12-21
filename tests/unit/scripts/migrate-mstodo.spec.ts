import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
    readRawBundle,
    runMigrationCli,
    writeRawBundle,
} from '../../../scripts/migrate-mstodo'
import type { MicrosoftTodoRawBundle } from '../../../shared/migration/microsoft-todo'
import { exportPackageSchema } from '../../../shared/validation/export'

const roots: string[] = []

async function tempRoot(): Promise<string> {
    const root = await mkdtemp(join(tmpdir(), 'caomei-mstodo-'))
    roots.push(root)
    return root
}

afterEach(async () => {
    while (roots.length) {
        const root = roots.pop()
        if (root) {
            await rm(root, { recursive: true, force: true })
        }
    }
})

function fixture(): MicrosoftTodoRawBundle {
    return {
        account: 'fixture',
        lists: [
            {
                id: 'list-1',
                displayName: '工作',
                tasks: [
                    {
                        id: 'task-1',
                        title: '任务一',
                        dueDateTime: { dateTime: '2026-12-10T09:00:00.0000000', timeZone: 'China Standard Time' },
                        checklistItems: [{ id: 'step-1', displayName: '步骤一', isChecked: false }],
                    },
                ],
            },
        ],
    }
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
    }
}

describe('migrate:mstodo CLI', () => {
    it('raw 目录读写往返并保持 checklistItems', async () => {
        const root = await tempRoot()
        const rawDir = join(root, 'raw')
        writeRawBundle(rawDir, fixture())
        expect(existsSync(join(rawDir, 'lists.json'))).toBe(true)
        expect(readdirSync(join(rawDir, 'tasks'))).toContain('list-1.json')
        expect(readdirSync(join(rawDir, 'checklists'))).toContain('task-1.json')
        const loaded = readRawBundle(rawDir)
        expect(loaded.lists[0]?.tasks?.[0]?.checklistItems).toEqual([
            { id: 'step-1', displayName: '步骤一', isChecked: false },
        ])
    })

    it('--dry-run 只打印计划且不写文件；正式运行写出导入包、提醒、警告与 import-map', async () => {
        const root = await tempRoot()
        const rawDir = join(root, 'raw')
        const outDir = join(root, 'out')
        writeRawBundle(rawDir, fixture())

        const dry = captureIo()
        const dryCode = await runMigrationCli(
            ['--raw', rawDir, '--out', outDir, '--dry-run'],
            dry.io,
            { MSTODO_CLIENT_ID: '11111111-2222-4333-8444-555555555555' },
            {
                now: new Date('2026-12-20T00:00:00.000Z'),
                fetchImpl: async () => {
                    throw new Error('--raw 模式不应访问网络')
                },
            },
        )
        expect(dryCode).toBe(0)
        expect(dry.logs.join('\n')).toContain('任务 create 1')
        expect(existsSync(outDir)).toBe(false)

        const run = captureIo()
        const code = await runMigrationCli(
            ['--raw', rawDir, '--out', outDir],
            run.io,
            {},
            { now: new Date('2026-12-20T00:00:00.000Z') },
        )
        expect(code).toBe(0)
        expect(run.errors).toEqual([])
        const packageJson = JSON.parse(readFileSync(join(outDir, 'normalized', 'import.json'), 'utf8'))
        expect(exportPackageSchema.safeParse(packageJson).success).toBe(true)
        expect(packageJson.tasks).toHaveLength(1)
        expect(packageJson.tasks[0].dueAt).toBe('2026-12-10T01:00:00.000Z')
        const reminders = JSON.parse(readFileSync(join(outDir, 'normalized', 'reminders.json'), 'utf8'))
        expect(reminders).toEqual([])
        const warnings = JSON.parse(readFileSync(join(outDir, 'warnings.json'), 'utf8')) as Array<{ code: string }>
        expect(warnings.map((item) => item.code)).toContain('limitation_my_day')
        const manifest = JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf8'))
        expect(manifest.plan.tasks.create).toBe(1)
        const firstMap = JSON.parse(readFileSync(join(outDir, 'import-map.json'), 'utf8'))
        expect(firstMap.tasks['list-1:task-1']).toBeTruthy()

        const second = captureIo()
        const secondCode = await runMigrationCli(
            ['--raw', rawDir, '--out', outDir],
            second.io,
            {},
            { now: new Date('2026-12-20T00:00:00.000Z') },
        )
        expect(secondCode).toBe(0)
        expect(second.logs.join('\n')).toContain('任务 create 0 / update 0 / unchanged 1')
        const secondMap = JSON.parse(readFileSync(join(outDir, 'import-map.json'), 'utf8'))
        expect(secondMap.tasks['list-1:task-1']).toBe(firstMap.tasks['list-1:task-1'])
        expect(secondMap.fingerprints).toEqual(firstMap.fingerprints)
    })

    it('缺少参数、互斥选项与 help 行为正确', async () => {
        const missing = captureIo()
        expect(await runMigrationCli([], missing.io, {})).toBe(1)
        expect(missing.errors.join('\n')).toContain('需要指定 --raw')

        const conflict = captureIo()
        expect(await runMigrationCli(['--raw', 'x', '--from-graph'], conflict.io, {})).toBe(1)
        expect(conflict.errors.join('\n')).toContain('不能同时使用')

        const forcedWithoutClient = captureIo()
        expect(await runMigrationCli(
            ['--from-graph', '--device-code', '--out', join(tmpdir(), 'never-created')],
            forcedWithoutClient.io,
            { MSTODO_ACCESS_TOKEN: 'legacy-token' },
            {
                fetchImpl: async () => {
                    throw new Error('缺少 client_id 时不应访问网络')
                },
            },
        )).toBe(1)
        expect(forcedWithoutClient.errors.join('\n')).toContain('MSTODO_CLIENT_ID')

        const help = captureIo()
        expect(await runMigrationCli(['--help'], help.io, {})).toBe(0)
        expect(help.logs.join('\n')).toContain('Microsoft To Do')
    })

    it('支持单个 raw JSON 与 --from-graph 缺 token 时报错，不产生副作用', async () => {
        const root = await tempRoot()
        const rawFile = join(root, 'bundle.json')
        await writeFile(rawFile, JSON.stringify({
            account: 'file-account',
            lists: [{ id: 'l1', displayName: '清单', tasks: [{ id: 't1', title: '任务' }] }],
        }), 'utf8')
        const outDir = join(root, 'out-file')
        const fileRun = captureIo()
        expect(await runMigrationCli(['--raw', rawFile, '--out', outDir], fileRun.io, {})).toBe(0)
        expect(existsSync(join(outDir, 'normalized', 'import.json'))).toBe(true)

        const graphRun = captureIo()
        const graphCode = await runMigrationCli(
            ['--from-graph', '--out', join(root, 'out-graph')],
            graphRun.io,
            {},
        )
        expect(graphCode).toBe(1)
        expect(graphRun.errors.join('\n')).toContain('MSTODO_ACCESS_TOKEN')
        expect(existsSync(join(root, 'out-graph'))).toBe(false)
    })

    it('--from-graph 设备码流程：保留临时 token 语义，不落盘 / 不打印 token 与 device_code', async () => {
        const root = await tempRoot()
        const outDir = join(root, 'out-device')
        let now = 0
        const sleeps: number[] = []
        let tokenCalls = 0
        const calledUrls: string[] = []
        const fetchImpl: typeof fetch = async (input, init) => {
            const url = requestUrl(input)
            calledUrls.push(url)
            if (url === 'https://login.example.test/common/oauth2/v2.0/devicecode') {
                const body = new URLSearchParams(String(init?.body))
                expect(body.get('client_id')).toBe('11111111-2222-4333-8444-555555555555')
                expect(body.get('scope')).toBe('Tasks.Read')
                return new Response(JSON.stringify({
                    device_code: 'device-code-secret',
                    user_code: 'ABCD-EFGH',
                    verification_uri: 'https://login.example.test/device',
                    expires_in: 600,
                    interval: 1,
                    message: '请在浏览器输入代码 ABCD-EFGH',
                }), { headers: { 'Content-Type': 'application/json' } })
            }
            if (url === 'https://login.example.test/common/oauth2/v2.0/token') {
                tokenCalls += 1
                const body = new URLSearchParams(String(init?.body))
                expect(body.get('device_code')).toBe('device-code-secret')
                expect(body.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:device_code')
                if (tokenCalls === 1) {
                    return new Response(JSON.stringify({ error: 'authorization_pending' }), {
                        status: 400,
                        headers: { 'Content-Type': 'application/json' },
                    })
                }
                if (tokenCalls === 2) {
                    return new Response(JSON.stringify({ error: 'slow_down' }), {
                        status: 400,
                        headers: { 'Content-Type': 'application/json' },
                    })
                }
                return new Response(JSON.stringify({ access_token: 'access-token-secret', token_type: 'Bearer' }), {
                    headers: { 'Content-Type': 'application/json' },
                })
            }
            if (url === 'https://graph.microsoft.com/v1.0/me/todo/lists?$top=100') {
                expect(new Headers(init?.headers).get('authorization')).toBe('Bearer access-token-secret')
                return new Response(JSON.stringify({ value: [{ id: 'list-1', displayName: '工作' }] }), {
                    headers: { 'Content-Type': 'application/json' },
                })
            }
            if (url.includes('/lists/list-1/tasks?$top=100')) {
                return new Response(JSON.stringify({
                    value: [{
                        id: 'task-1',
                        title: '真实任务',
                        hasAttachments: true,
                        isReminderOn: true,
                        reminderDateTime: { dateTime: '2026-12-10T08:30:00.0000000', timeZone: 'China Standard Time' },
                        recurrence: {
                            pattern: { type: 'daily', interval: 1 },
                            range: {
                                type: 'numbered',
                                startDate: '2026-12-10',
                                numberOfOccurrences: 3,
                                recurrenceTimeZone: 'China Standard Time',
                            },
                        },
                    }],
                }), { headers: { 'Content-Type': 'application/json' } })
            }
            if (url.includes('/tasks/task-1/checklistItems')) {
                return new Response(JSON.stringify({
                    value: [{ id: 'step-1', displayName: '步骤一', isChecked: false }],
                }), { headers: { 'Content-Type': 'application/json' } })
            }
            if (url.includes('/tasks/task-1/attachments')) {
                return new Response(JSON.stringify({
                    value: [{ id: 'att-1', name: 'a.txt', contentType: 'text/plain', size: 2 }],
                }), { headers: { 'Content-Type': 'application/json' } })
            }
            throw new Error(`unexpected request: ${url}`)
        }
        const run = captureIo()
        const code = await runMigrationCli(
            ['--from-graph', '--out', outDir],
            run.io,
            { MSTODO_CLIENT_ID: '11111111-2222-4333-8444-555555555555' },
            {
                fetchImpl,
                authBaseUrl: 'https://login.example.test',
                sleep: async (ms) => {
                    sleeps.push(ms)
                    now += ms
                },
                authNow: () => now,
                now: new Date('2026-12-20T00:00:00.000Z'),
            },
        )
        expect(code).toBe(0)
        expect(run.errors).toEqual([])
        const logs = run.logs.join('\n')
        expect(logs).toContain('https://login.example.test/device')
        expect(logs).toContain('ABCD-EFGH')
        expect(logs).not.toContain('device-code-secret')
        expect(logs).not.toContain('access-token-secret')
        expect(sleeps).toEqual([1000, 1000, 6000])
        expect(tokenCalls).toBe(3)
        expect(calledUrls.filter((url) => url.includes('/oauth2/')).length).toBe(4)
        const imported = JSON.parse(readFileSync(join(outDir, 'normalized', 'import.json'), 'utf8'))
        expect(exportPackageSchema.safeParse(imported).success).toBe(true)
        expect(imported.tasks[0].rrule).toBe('FREQ=DAILY;INTERVAL=1;COUNT=3')
        const reminders = JSON.parse(readFileSync(join(outDir, 'normalized', 'reminders.json'), 'utf8'))
        expect(reminders).toHaveLength(1)
        expect(reminders[0].sourceTaskId).toBe('task-1')
        const writtenFiles = [
            join(outDir, 'raw', 'lists.json'),
            join(outDir, 'raw', 'tasks', 'list-1.json'),
            join(outDir, 'raw', 'checklists', 'task-1.json'),
            join(outDir, 'normalized', 'import.json'),
            join(outDir, 'normalized', 'reminders.json'),
            join(outDir, 'warnings.json'),
            join(outDir, 'manifest.json'),
            join(outDir, 'import-map.json'),
        ]
        for (const file of writtenFiles) {
            expect(existsSync(file), file).toBe(true)
            const content = readFileSync(file, 'utf8')
            expect(content).not.toContain('access-token-secret')
            expect(content).not.toContain('device-code-secret')
        }
    })

    it('--device-code 可覆盖已有 MSTODO_ACCESS_TOKEN，传递 tenant 且 dry-run 不写文件', async () => {
        const root = await tempRoot()
        const outDir = join(root, 'out-device-dry')
        let now = 0
        const authUrls: string[] = []
        const fetchImpl: typeof fetch = async (input, init) => {
            const url = requestUrl(input)
            if (url.includes('/oauth2/')) {
                authUrls.push(url)
                if (url.endsWith('/consumers/oauth2/v2.0/devicecode')) {
                    const body = new URLSearchParams(String(init?.body))
                    expect(body.get('scope')).toBe('Tasks.Read')
                    return new Response(JSON.stringify({
                        device_code: 'device-code-secret',
                        user_code: 'WXYZ-1234',
                        verification_uri: 'https://login.example.test/device',
                        expires_in: 60,
                        interval: 1,
                    }), { headers: { 'Content-Type': 'application/json' } })
                }
                if (url.endsWith('/consumers/oauth2/v2.0/token')) {
                    return new Response(JSON.stringify({ access_token: 'device-access-token', token_type: 'Bearer' }), {
                        headers: { 'Content-Type': 'application/json' },
                    })
                }
            }
            if (url === 'https://graph.microsoft.com/v1.0/me/todo/lists?$top=100') {
                expect(new Headers(init?.headers).get('authorization')).toBe('Bearer device-access-token')
                return new Response(JSON.stringify({ value: [] }), { headers: { 'Content-Type': 'application/json' } })
            }
            throw new Error(`unexpected request: ${url}`)
        }
        const run = captureIo()
        const code = await runMigrationCli(
            ['--from-graph', '--device-code', '--tenant', 'consumers', '--out', outDir, '--dry-run'],
            run.io,
            {
                MSTODO_ACCESS_TOKEN: 'legacy-token-should-not-be-used',
                MSTODO_CLIENT_ID: '11111111-2222-4333-8444-555555555555',
            },
            {
                fetchImpl,
                authBaseUrl: 'https://login.example.test',
                sleep: async (ms) => {
                    now += ms
                },
                authNow: () => now,
            },
        )
        expect(code).toBe(0)
        expect(run.errors).toEqual([])
        expect(authUrls).toEqual([
            'https://login.example.test/consumers/oauth2/v2.0/devicecode',
            'https://login.example.test/consumers/oauth2/v2.0/token',
        ])
        const logs = run.logs.join('\n')
        expect(logs).toContain('WXYZ-1234')
        expect(logs).not.toContain('legacy-token-should-not-be-used')
        expect(logs).not.toContain('device-access-token')
        expect(existsSync(outDir)).toBe(false)
    })

    it('保留 MSTODO_ACCESS_TOKEN 临时 token 路径，不触发设备码登录', async () => {
        const root = await tempRoot()
        const calledUrls: string[] = []
        const fetchImpl: typeof fetch = async (input, init) => {
            const url = requestUrl(input)
            calledUrls.push(url)
            expect(new Headers(init?.headers).get('authorization')).toBe('Bearer legacy-token')
            if (url === 'https://graph.microsoft.com/v1.0/me/todo/lists?$top=100') {
                return new Response(JSON.stringify({ value: [] }), { headers: { 'Content-Type': 'application/json' } })
            }
            throw new Error(`unexpected request: ${url}`)
        }
        const run = captureIo()
        const code = await runMigrationCli(
            ['--from-graph', '--out', join(root, 'out-token'), '--dry-run'],
            run.io,
            { MSTODO_ACCESS_TOKEN: 'legacy-token' },
            { fetchImpl },
        )
        expect(code).toBe(0)
        expect(run.errors).toEqual([])
        expect(calledUrls).toEqual(['https://graph.microsoft.com/v1.0/me/todo/lists?$top=100'])
        expect(run.logs.join('\n')).not.toContain('legacy-token')
        expect(existsSync(join(root, 'out-token'))).toBe(false)
    })
})
