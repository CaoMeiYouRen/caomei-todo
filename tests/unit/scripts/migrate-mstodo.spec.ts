import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
    readRawBundle,
    runMigrationCli,
    writeMigrationOutputs,
    writeRawBundle,
} from '../../../scripts/migrate-mstodo'
import {
    createEmptyImportMap,
    type MicrosoftTodoRawBundle,
} from '../../../shared/migration/microsoft-todo'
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

describe('migrate:mstodo CLI 进度与容错', () => {
    it('TTY 与非 TTY 均输出阶段进度，且不输出任务内容或 token', async () => {
        const root = await tempRoot()
        const base = 'https://graph.example.test/v1.0'
        const fetchImpl: typeof fetch = async (input) => {
            const url = requestUrl(input)
            if (url === `${base}/me/todo/lists?$top=100`) {
                return new Response(JSON.stringify({ value: [{ id: 'list-1', displayName: '私密清单标题' }] }), {
                    headers: { 'Content-Type': 'application/json' },
                })
            }
            if (url === `${base}/me/todo/lists/list-1/tasks?$top=100`) {
                return new Response(JSON.stringify({
                    value: [{
                        id: 'task-1',
                        title: '私密任务标题-不应出现',
                        hasAttachments: true,
                        checklistItems: undefined,
                    }],
                }), { headers: { 'Content-Type': 'application/json' } })
            }
            if (url === `${base}/me/todo/lists/list-1/tasks/task-1/checklistItems`) {
                return new Response(JSON.stringify({
                    value: [{ id: 'step-1', displayName: '私密步骤标题', isChecked: false }],
                }), { headers: { 'Content-Type': 'application/json' } })
            }
            if (url === `${base}/me/todo/lists/list-1/tasks/task-1/attachments`) {
                return new Response(JSON.stringify({ value: [] }), { headers: { 'Content-Type': 'application/json' } })
            }
            throw new Error(`unexpected request: ${url}`)
        }
        const ttyChunks: string[] = []
        const ttyLogs: string[] = []
        const ttyErrors: string[] = []
        const ttyIo = {
            log: (message: string) => ttyLogs.push(message),
            error: (message: string) => ttyErrors.push(message),
            isTTY: true,
            write: (chunk: string) => ttyChunks.push(chunk),
        }
        const ttyCode = await runMigrationCli(
            ['--from-graph', '--out', join(root, 'out-tty')],
            ttyIo,
            { MSTODO_ACCESS_TOKEN: 'secret-token-xyz' },
            {
                fetchImpl,
                graphBaseUrl: base,
                progressNow: () => 5000,
                progressRenderIntervalMs: 0,
                progressTickMs: 1000,
            },
        )
        expect(ttyCode).toBe(0)
        expect(ttyErrors).toEqual([])
        const rendered = ttyChunks.join('')
        expect(rendered).toContain('\r\x1b[K')
        for (const label of ['[拉取清单]', '[拉取任务]', '[拉取步骤]', '[拉取附件元数据]', '[规范化]', '[写入文件]']) {
            expect(rendered, label).toContain(label)
        }
        expect(rendered).toContain('任务 1')
        expect(rendered).toContain('步骤 1')
        expect(rendered).toContain('附件元数据 0')
        const ttyAll = `${rendered}\n${ttyLogs.join('\n')}`
        expect(ttyAll).not.toContain('secret-token-xyz')
        expect(ttyAll).not.toContain('私密清单标题')
        expect(ttyAll).not.toContain('私密任务标题-不应出现')
        expect(ttyAll).not.toContain('私密步骤标题')

        const plain = captureIo()
        const plainCode = await runMigrationCli(
            ['--from-graph', '--out', join(root, 'out-plain')],
            plain.io,
            { MSTODO_ACCESS_TOKEN: 'secret-token-xyz' },
            {
                fetchImpl,
                graphBaseUrl: base,
                progressNow: () => 5000,
                progressLogIntervalMs: 0,
                progressTickMs: 1000,
            },
        )
        expect(plainCode).toBe(0)
        expect(plain.errors).toEqual([])
        const plainLogs = plain.logs.join('\n')
        for (const label of ['[拉取清单]', '[拉取任务]', '[拉取步骤]', '[拉取附件元数据]', '[规范化]', '[写入文件]']) {
            expect(plainLogs, label).toContain(label)
        }
        expect(plainLogs).not.toContain('\r')
        expect(plainLogs).not.toContain('\x1b[')
        expect(plainLogs).not.toContain('secret-token-xyz')
        expect(plainLogs).not.toContain('私密任务标题-不应出现')
        expect(plainLogs).not.toContain('私密步骤标题')
    })

    it('TTY 设备码提示不会粘在临时状态行后', async () => {
        const root = await tempRoot()
        let now = 0
        const fetchImpl: typeof fetch = async (input) => {
            const url = requestUrl(input)
            if (url === 'https://login.example.test/common/oauth2/v2.0/devicecode') {
                return new Response(JSON.stringify({
                    device_code: 'device-code-secret',
                    user_code: 'ABCD-EFGH',
                    verification_uri: 'https://login.example.test/device',
                    expires_in: 60,
                    interval: 1,
                }), { headers: { 'Content-Type': 'application/json' } })
            }
            if (url === 'https://login.example.test/common/oauth2/v2.0/token') {
                return new Response(JSON.stringify({ access_token: 'access-token-secret', token_type: 'Bearer' }), {
                    headers: { 'Content-Type': 'application/json' },
                })
            }
            if (url === 'https://graph.microsoft.com/v1.0/me/todo/lists?$top=100') {
                return new Response(JSON.stringify({ value: [] }), { headers: { 'Content-Type': 'application/json' } })
            }
            throw new Error(`unexpected request: ${url}`)
        }
        const chunks: string[] = []
        const errors: string[] = []
        const io = {
            log: (message: string) => chunks.push(`${message}\n`),
            error: (message: string) => errors.push(message),
            isTTY: true,
            write: (chunk: string) => chunks.push(chunk),
        }
        const code = await runMigrationCli(
            ['--from-graph', '--out', join(root, 'out-tty-auth')],
            io,
            { MSTODO_CLIENT_ID: '11111111-2222-4333-8444-555555555555' },
            {
                fetchImpl,
                authBaseUrl: 'https://login.example.test',
                authNow: () => now,
                sleep: async (ms) => {
                    now += ms
                },
                progressNow: () => 5000,
                progressRenderIntervalMs: 0,
                progressLogIntervalMs: 0,
                progressTickMs: 1000,
            },
        )
        expect(code).toBe(0)
        expect(errors).toEqual([])
        const rendered = chunks.join('')
        expect(rendered).toContain('\n请在浏览器打开：https://login.example.test/device')
        expect(rendered).toContain('\n输入一次性设备码：ABCD-EFGH')
        expect(rendered).toContain('\n设备码授权完成，开始只读拉取 Graph 数据…')
        expect(rendered).not.toContain('access-token-secret')
        expect(rendered).not.toContain('device-code-secret')
    })

    it('同进程内自动重试不需要重新设备码授权，token 不落盘', async () => {
        const root = await tempRoot()
        const outDir = join(root, 'out-retry')
        let now = 0
        let deviceCodeCalls = 0
        let tokenCalls = 0
        let graphListCalls = 0
        const graphSleeps: number[] = []
        const fetchImpl: typeof fetch = async (input, init) => {
            const url = requestUrl(input)
            if (url === 'https://login.example.test/common/oauth2/v2.0/devicecode') {
                deviceCodeCalls += 1
                return new Response(JSON.stringify({
                    device_code: 'device-code-secret',
                    user_code: 'ABCD-EFGH',
                    verification_uri: 'https://login.example.test/device',
                    expires_in: 60,
                    interval: 1,
                }), { headers: { 'Content-Type': 'application/json' } })
            }
            if (url === 'https://login.example.test/common/oauth2/v2.0/token') {
                tokenCalls += 1
                return new Response(JSON.stringify({ access_token: 'access-token-secret', token_type: 'Bearer' }), {
                    headers: { 'Content-Type': 'application/json' },
                })
            }
            if (url === 'https://graph.microsoft.com/v1.0/me/todo/lists?$top=100') {
                graphListCalls += 1
                expect(new Headers(init?.headers).get('authorization')).toBe('Bearer access-token-secret')
                if (graphListCalls === 1) {
                    return new Response(JSON.stringify({ error: { code: 'ServiceUnavailable' } }), {
                        status: 503,
                        headers: { 'Content-Type': 'application/json', 'Retry-After': '0' },
                    })
                }
                return new Response(JSON.stringify({ value: [] }), { headers: { 'Content-Type': 'application/json' } })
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
                authNow: () => now,
                sleep: async (ms) => {
                    now += ms
                },
                graphSleep: async (ms) => {
                    graphSleeps.push(ms)
                },
                graphRetryDelayMs: 0,
            },
        )
        expect(code).toBe(0)
        expect(run.errors).toEqual([])
        expect(deviceCodeCalls).toBe(1)
        expect(tokenCalls).toBe(1)
        expect(graphListCalls).toBe(2)
        expect(graphSleeps).toEqual([0])
        expect(existsSync(join(outDir, 'normalized', 'import.json'))).toBe(true)
        expect(run.logs.join('\n')).not.toContain('access-token-secret')
        expect(run.logs.join('\n')).not.toContain('device-code-secret')
        expect(readdirSync(root).filter((name) => name.includes('.staging-') || name.includes('.backup-'))).toEqual([])
    })

    it('Graph 401 不可重试：清晰报错、提示重跑需重新授权且不覆盖已有输出', async () => {
        const root = await tempRoot()
        const outDir = join(root, 'out-fail')
        mkdirSync(join(outDir, 'normalized'), { recursive: true })
        writeFileSync(join(outDir, 'manifest.json'), '{"old":true}\n', 'utf8')
        writeFileSync(join(outDir, 'normalized', 'import.json'), '{"oldImport":true}\n', 'utf8')
        writeFileSync(join(outDir, 'keep.txt'), 'keep-me\n', 'utf8')
        let now = 0
        let deviceCodeCalls = 0
        let tokenCalls = 0
        const fetchImpl: typeof fetch = async (input) => {
            const url = requestUrl(input)
            if (url === 'https://login.example.test/common/oauth2/v2.0/devicecode') {
                deviceCodeCalls += 1
                return new Response(JSON.stringify({
                    device_code: 'device-code-secret',
                    user_code: 'ABCD-EFGH',
                    verification_uri: 'https://login.example.test/device',
                    expires_in: 60,
                    interval: 1,
                }), { headers: { 'Content-Type': 'application/json' } })
            }
            if (url === 'https://login.example.test/common/oauth2/v2.0/token') {
                tokenCalls += 1
                return new Response(JSON.stringify({ access_token: 'access-token-secret', token_type: 'Bearer' }), {
                    headers: { 'Content-Type': 'application/json' },
                })
            }
            if (url === 'https://graph.microsoft.com/v1.0/me/todo/lists?$top=100') {
                return new Response(JSON.stringify({
                    error: { code: 'InvalidAuthenticationToken', error_description: 'sensitive-body-should-not-leak' },
                }), { status: 401, headers: { 'Content-Type': 'application/json' } })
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
                authNow: () => now,
                sleep: async (ms) => {
                    now += ms
                },
                graphSleep: async () => {
                    throw new Error('401 不应重试')
                },
            },
        )
        expect(code).toBe(1)
        expect(deviceCodeCalls).toBe(1)
        expect(tokenCalls).toBe(1)
        const errors = run.errors.join('\n')
        expect(errors).toContain('迁移失败')
        expect(errors).toContain('鉴权失败（HTTP 401）')
        expect(errors).toContain('可重试：否')
        expect(errors).toContain('已获取进度：[拉取清单]')
        expect(errors).toContain('重新运行命令')
        expect(errors).toContain('无需清理本地 token')
        expect(errors).toContain('输出保护')
        expect(errors).not.toContain('access-token-secret')
        expect(errors).not.toContain('device-code-secret')
        expect(errors).not.toContain('sensitive-body-should-not-leak')
        expect(run.logs.join('\n')).not.toContain('access-token-secret')
        expect(readFileSync(join(outDir, 'manifest.json'), 'utf8')).toBe('{"old":true}\n')
        expect(readFileSync(join(outDir, 'normalized', 'import.json'), 'utf8')).toBe('{"oldImport":true}\n')
        expect(readFileSync(join(outDir, 'keep.txt'), 'utf8')).toBe('keep-me\n')
        expect(existsSync(join(outDir, 'warnings.json'))).toBe(false)
        expect(readdirSync(root).filter((name) => name.includes('.staging-') || name.includes('.backup-'))).toEqual([])
    })

    it('暂时性错误重试耗尽后输出可重试元信息与下一步，且不写入半成品', async () => {
        const root = await tempRoot()
        const outDir = join(root, 'out-exhausted')
        const sleeps: number[] = []
        let calls = 0
        const fetchImpl: typeof fetch = async () => {
            calls += 1
            return new Response(JSON.stringify({ error: { code: 'ServiceUnavailable' } }), {
                status: 503,
                headers: { 'Content-Type': 'application/json' },
            })
        }
        const run = captureIo()
        const code = await runMigrationCli(
            ['--from-graph', '--out', outDir],
            run.io,
            { MSTODO_ACCESS_TOKEN: 'secret-token-xyz' },
            {
                fetchImpl,
                graphMaxRetries: 2,
                graphRetryDelayMs: 10,
                graphSleep: async (ms) => {
                    sleeps.push(ms)
                },
            },
        )
        expect(code).toBe(1)
        expect(calls).toBe(3)
        expect(sleeps).toEqual([10, 20])
        const errors = run.errors.join('\n')
        expect(errors).toContain('错误类型：HTTP 错误（HTTP 503）')
        expect(errors).toContain('可重试：是（已自动重试 2/2 次）')
        expect(errors).toContain('重新运行命令')
        expect(errors).toContain('不支持断点续传')
        expect(errors).not.toContain('secret-token-xyz')
        expect(existsSync(outDir)).toBe(false)
    })

    it('输出写入使用暂存与原子替换：写入失败保留旧输出，成功后替换并清理临时目录', async () => {
        const root = await tempRoot()
        const outDir = join(root, 'out-atomic')
        mkdirSync(join(outDir, 'normalized'), { recursive: true })
        writeFileSync(join(outDir, 'manifest.json'), '{"old":true}\n', 'utf8')
        writeFileSync(join(outDir, 'normalized', 'import.json'), '{"oldImport":true}\n', 'utf8')
        writeFileSync(join(outDir, 'keep.txt'), 'keep-me\n', 'utf8')
        const payload = {
            fromGraph: true,
            rawBundle: fixture(),
            importMapPath: join(outDir, 'import-map.json'),
            importMap: createEmptyImportMap('fixture'),
            packageValue: { lists: [], tasks: [] },
            reminders: [],
            warnings: [],
            manifest: { newManifest: true },
        }
        const failingWrite = ((path: Parameters<typeof writeFileSync>[0], data: Parameters<typeof writeFileSync>[1], encoding: Parameters<typeof writeFileSync>[2]) => {
            if (String(path).endsWith('manifest.json')) {
                throw new Error('disk full')
            }
            writeFileSync(path, data, encoding)
        }) as typeof writeFileSync
        expect(() => writeMigrationOutputs(outDir, payload, { writeFileImpl: failingWrite })).toThrow(/disk full/)
        expect(readFileSync(join(outDir, 'manifest.json'), 'utf8')).toBe('{"old":true}\n')
        expect(readFileSync(join(outDir, 'normalized', 'import.json'), 'utf8')).toBe('{"oldImport":true}\n')
        expect(readFileSync(join(outDir, 'keep.txt'), 'utf8')).toBe('keep-me\n')
        expect(existsSync(join(outDir, 'warnings.json'))).toBe(false)
        expect(readdirSync(root).filter((name) => name.includes('.staging-') || name.includes('.backup-'))).toEqual([])

        writeMigrationOutputs(outDir, payload)
        expect(readFileSync(join(outDir, 'manifest.json'), 'utf8')).toContain('newManifest')
        expect(readFileSync(join(outDir, 'normalized', 'import.json'), 'utf8')).toContain('"lists": []')
        expect(existsSync(join(outDir, 'raw', 'lists.json'))).toBe(true)
        expect(readFileSync(join(outDir, 'keep.txt'), 'utf8')).toBe('keep-me\n')
        expect(readdirSync(root).filter((name) => name.includes('.staging-') || name.includes('.backup-'))).toEqual([])

        writeFileSync(join(outDir, 'raw', 'sentinel.txt'), 'raw-keep\n', 'utf8')
        writeMigrationOutputs(outDir, { ...payload, fromGraph: false })
        expect(readFileSync(join(outDir, 'raw', 'sentinel.txt'), 'utf8')).toBe('raw-keep\n')
    })

    it('提交阶段失败可完整回滚；回滚恢复失败时保留备份并提示路径', async () => {
        const root = await tempRoot()
        const outDir = join(root, 'out-commit-fail')
        mkdirSync(join(outDir, 'normalized'), { recursive: true })
        writeFileSync(join(outDir, 'manifest.json'), '{"old":true}\n', 'utf8')
        writeFileSync(join(outDir, 'warnings.json'), '["oldWarn"]\n', 'utf8')
        writeFileSync(join(outDir, 'normalized', 'import.json'), '{"oldImport":true}\n', 'utf8')
        const payload = {
            fromGraph: false,
            rawBundle: fixture(),
            importMapPath: join(outDir, 'import-map.json'),
            importMap: createEmptyImportMap('fixture'),
            packageValue: { lists: [], tasks: [] },
            reminders: [],
            warnings: [],
            manifest: { newManifest: true },
        }
        let failOnce = true
        const flakyRename = ((oldPath: Parameters<typeof renameSync>[0], newPath: Parameters<typeof renameSync>[1]) => {
            if (failOnce && String(oldPath).includes('normalized') && String(oldPath).includes('.staging-')) {
                failOnce = false
                throw new Error('rename boom')
            }
            renameSync(oldPath, newPath)
        }) as typeof renameSync
        expect(() => writeMigrationOutputs(outDir, payload, { renameImpl: flakyRename })).toThrow(/rename boom/)
        expect(readFileSync(join(outDir, 'manifest.json'), 'utf8')).toBe('{"old":true}\n')
        expect(readFileSync(join(outDir, 'warnings.json'), 'utf8')).toBe('["oldWarn"]\n')
        expect(readFileSync(join(outDir, 'normalized', 'import.json'), 'utf8')).toBe('{"oldImport":true}\n')
        expect(readdirSync(root).filter((name) => name.includes('.staging-') || name.includes('.backup-'))).toEqual([])

        let failRestore = true
        const brokenRestoreRename = ((oldPath: Parameters<typeof renameSync>[0], newPath: Parameters<typeof renameSync>[1]) => {
            if (String(oldPath).includes('normalized') && String(oldPath).includes('.staging-')) {
                throw new Error('rename boom')
            }
            if (String(oldPath).includes('.backup-') && failRestore) {
                failRestore = false
                throw new Error('restore boom')
            }
            renameSync(oldPath, newPath)
        }) as typeof renameSync
        expect(() => writeMigrationOutputs(outDir, payload, { renameImpl: brokenRestoreRename })).toThrow(/回滚不完整/)
        const leftovers = readdirSync(root).filter((name) => name.includes('.backup-'))
        expect(leftovers).toHaveLength(1)
        const backupName = leftovers[0] ?? ''
        expect(readFileSync(join(root, backupName, 'normalized', 'import.json'), 'utf8')).toBe('{"oldImport":true}\n')
    })

    it('自定义 import-map 路径与受管输出冲突时拒绝写入且保留旧输出', async () => {
        const root = await tempRoot()
        const outDir = join(root, 'out-import-map-conflict')
        mkdirSync(join(outDir, 'normalized'), { recursive: true })
        writeFileSync(join(outDir, 'manifest.json'), '{"old":true}\n', 'utf8')
        writeFileSync(join(outDir, 'normalized', 'import.json'), '{"oldImport":true}\n', 'utf8')
        const payload = {
            fromGraph: false,
            rawBundle: fixture(),
            importMapPath: join(outDir, 'normalized', 'import.json'),
            importMap: createEmptyImportMap('fixture'),
            packageValue: { lists: [], tasks: [] },
            reminders: [],
            warnings: [],
            manifest: { newManifest: true },
        }
        expect(() => writeMigrationOutputs(outDir, payload)).toThrow(/不能与受管输出重名/)
        expect(() => writeMigrationOutputs(outDir, { ...payload, importMapPath: join(outDir, 'manifest.json') })).toThrow(/不能与受管输出重名/)
        expect(readFileSync(join(outDir, 'manifest.json'), 'utf8')).toBe('{"old":true}\n')
        expect(readFileSync(join(outDir, 'normalized', 'import.json'), 'utf8')).toBe('{"oldImport":true}\n')
        expect(readdirSync(root).filter((name) => name.includes('.staging-') || name.includes('.backup-'))).toEqual([])

        writeMigrationOutputs(outDir, { ...payload, importMapPath: join(outDir, '..custom-map', 'import-map.json') })
        expect(existsSync(join(outDir, '..custom-map', 'import-map.json'))).toBe(true)
    })
})
