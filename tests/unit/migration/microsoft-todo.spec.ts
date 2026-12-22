import { describe, expect, it } from 'vitest'
import {
    convertMicrosoftTodo,
    createEmptyImportMap,
    graphBodyToText,
    normalizeImportMap,
    type MicrosoftTodoRawBundle,
} from '../../../shared/migration/microsoft-todo'
import { fetchMicrosoftTodoRaw, GraphRequestError } from '../../../shared/migration/microsoft-todo-graph'
import type { MigrationProgressUpdate } from '../../../shared/migration/microsoft-todo-progress'
import { exportPackageSchema } from '../../../shared/validation/export'

function idFactory(kind: string, key: string): string {
    return `${kind}-${Buffer.from(key).toString('hex')}`
}

function sampleRaw(): MicrosoftTodoRawBundle {
    return {
        account: 'fixture-account',
        lists: [
            {
                id: 'list-1',
                displayName: '工作',
                tasks: [
                    {
                        id: 'task-1',
                        title: '写周报',
                        importance: 'high',
                        status: 'inProgress',
                        body: {
                            contentType: 'html',
                            content: '<p>第一段</p><p>第二段<br>换行 &amp; 实体</p><script>alert(1)</script>',
                        },
                        dueDateTime: { dateTime: '2026-12-10T09:00:00.0000000', timeZone: 'China Standard Time' },
                        startDateTime: { dateTime: '2026-12-09T08:00:00.0000000', timeZone: 'China Standard Time' },
                        isReminderOn: true,
                        reminderDateTime: { dateTime: '2026-12-10T08:30:00.0000000', timeZone: 'China Standard Time' },
                        recurrence: {
                            pattern: { type: 'daily', interval: 2 },
                            range: {
                                type: 'numbered',
                                startDate: '2026-12-10',
                                numberOfOccurrences: 5,
                                recurrenceTimeZone: 'China Standard Time',
                            },
                        },
                        categories: ['工作', '重要'],
                        checklistItems: [
                            { id: 'step-2', displayName: '第二步', isChecked: true, createdDateTime: '2026-12-09T02:00:00Z' },
                            { id: 'step-1', displayName: '第一步', isChecked: false, createdDateTime: '2026-12-09T01:00:00Z' },
                        ],
                    },
                    {
                        id: 'task-1',
                        title: '重复源键应跳过',
                    },
                    {
                        id: 'task-2',
                        title: '等待他人',
                        status: 'waitingOnOthers',
                        importance: 'low',
                        hasAttachments: true,
                        isReminderOn: true,
                    },
                    {
                        id: 'task-3',
                        title: '已完成任务',
                        status: 'completed',
                        completedDateTime: { dateTime: '2026-12-09T10:00:00.0000000', timeZone: 'UTC' },
                    },
                    {
                        id: 'task-4',
                        title: '每月第二个周四',
                        status: 'deferred',
                        recurrence: {
                            pattern: { type: 'relativeMonthly', interval: 1, daysOfWeek: ['thursday', 'friday'], index: 'second' },
                            range: { type: 'noEnd', startDate: '2026-12-09' },
                        },
                    },
                ],
            },
            {
                id: 'list-2',
                displayName: '共享清单',
                isShared: true,
                wellknownListName: 'flaggedEmails',
                tasks: [
                    { id: 'task-5', title: '无时间提醒', isReminderOn: true },
                    { id: 'task-6', title: '' },
                ],
            },
        ],
    }
}

describe('Microsoft To Do 字段映射与保真限制', () => {
    it('映射清单、任务、步骤、标签、提醒、重复规则并输出警告', () => {
        const result = convertMicrosoftTodo(sampleRaw(), {
            now: new Date('2026-12-20T00:00:00.000Z'),
            idFactory,
        })
        expect(exportPackageSchema.safeParse(result.package).success).toBe(true)
        expect(result.package.lists).toHaveLength(2)
        expect(result.package.tasks).toHaveLength(6)
        expect(result.package.groups).toEqual([])
        const task1 = result.package.tasks.find((task) => task.title === '写周报')
        expect(task1).toMatchObject({
            notes: '第一段\n第二段\n换行 & 实体',
            status: 'doing',
            importance: 1,
            dueAt: '2026-12-10T01:00:00.000Z',
            dueTz: 'Asia/Shanghai',
            scheduledStart: '2026-12-09T00:00:00.000Z',
            rrule: 'FREQ=DAILY;INTERVAL=2;COUNT=5',
            rruleDtstart: '2026-12-09T16:00:00.000Z',
            tz: 'Asia/Shanghai',
            nextOccurrenceAt: '2026-12-09T16:00:00.000Z',
        })
        expect(task1?.steps.map((step) => step.title)).toEqual(['第一步', '第二步'])
        expect(task1?.steps.map((step) => step.done)).toEqual([false, true])
        expect(task1?.tags.map((tag) => tag.name)).toEqual(['工作', '重要'])
        expect(result.reminders).toEqual([
            expect.objectContaining({
                sourceListId: 'list-1',
                sourceTaskId: 'task-1',
                taskId: task1?.id,
                anchor: 'absolute',
                absoluteAt: '2026-12-10T00:30:00.000Z',
                channels: ['webpush'],
            }),
        ])
        const task2 = result.package.tasks.find((task) => task.title === '等待他人')
        expect(task2?.status).toBe('todo')
        expect(task2?.importance).toBe(0)
        expect(task2?.tags.map((tag) => tag.name)).toContain('waiting')
        expect(task2?.dueTz).toBeNull()
        const task3 = result.package.tasks.find((task) => task.title === '已完成任务')
        expect(task3?.status).toBe('done')
        expect(task3?.completedAt).toBe('2026-12-09T10:00:00.000Z')
        const task4 = result.package.tasks.find((task) => task.title === '每月第二个周四')
        expect(task4?.rrule).toBe('FREQ=MONTHLY;INTERVAL=1;BYDAY=2TH')
        expect(task4?.tags.map((tag) => tag.name)).toContain('deferred')
        expect(result.package.tasks.find((task) => task.title === '(无标题)')).toBeDefined()

        const codes = new Set(result.warnings.map((item) => item.code))
        for (const code of [
            'shared_list_limited',
            'flagged_emails_list',
            'low_importance_flattened',
            'status_waiting_on_others',
            'status_deferred',
            'attachments_deferred',
            'reminder_missing_time',
            'task_title_missing',
            'notes_html_sanitized',
            'duplicate_task',
            'recurrence_multiple_days_unsupported',
            'limitation_my_day',
            'limitation_groups',
            'limitation_attachments',
        ]) {
            expect(codes.has(code), code).toBe(true)
        }
        expect(result.plan.lists).toEqual({ create: 2, update: 0, unchanged: 0 })
        expect(result.plan.tasks).toEqual({ create: 6, update: 0, unchanged: 0 })
        expect(result.manifest.raw).toMatchObject({ lists: 2, tasks: 6, steps: 2, attachments: 0 })
        expect(result.manifest.normalized).toMatchObject({ lists: 2, tasks: 6, steps: 2, tags: 4, reminders: 1 })
    })

    it('HTML 非法数字实体不抛异常；非法 import-map 字段类型被拒绝', () => {
        expect(() => graphBodyToText('<p>&#99999999; &#x110000; &amp; ok</p>')).not.toThrow()
        expect(graphBodyToText('<p>&#99999999; &#x110000; &amp; ok</p>')).toBe('&#99999999; &#x110000; & ok')
        expect(graphBodyToText('<p>a</p><script >bad()</script ><style>b{}</style><br/>c')).toBe('a\n\nc')
        expect(graphBodyToText('İ<script>bad()</script>ok')).toBe('İok')
        expect(graphBodyToText('<script\f>bad()</script>tail')).toBe('tail')
        expect(graphBodyToText('<script>var a=1; // </scriptx>\nvar b=2;</script>tail')).toBe('tail')
        expect(() => normalizeImportMap({
            version: 1,
            source: 'microsoft-todo',
            lists: [],
            tasks: {},
            steps: {},
            tags: {},
            fingerprints: {},
        })).toThrow(/字符串映射/)
    })

    it('重复清单 / 步骤跳过并告警；超长字段截断并告警', () => {
        const longTitle = '长'.repeat(501)
        const longNotes = '注'.repeat(20_001)
        const raw: MicrosoftTodoRawBundle = {
            lists: [
                {
                    id: 'dup-list',
                    displayName: '重'.repeat(121),
                    tasks: [
                        {
                            id: 't1',
                            title: longTitle,
                            body: { contentType: 'text', content: longNotes },
                            dueDateTime: { dateTime: '2026-02-31T10:00:00', timeZone: 'UTC' },
                            checklistItems: [
                                { id: 's1', displayName: '步骤', isChecked: false },
                                { id: 's1', displayName: '重复步骤', isChecked: true },
                            ],
                        },
                    ],
                },
                { id: 'dup-list', displayName: '重复清单', tasks: [] },
            ],
        }
        const result = convertMicrosoftTodo(raw, { now: new Date('2026-12-20T00:00:00.000Z'), idFactory })
        const codes = new Set(result.warnings.map((warning) => warning.code))
        for (const code of ['duplicate_list', 'duplicate_step', 'task_title_truncated', 'notes_truncated', 'list_name_truncated', 'invalid_date']) {
            expect(codes.has(code), code).toBe(true)
        }
        expect(result.package.lists).toHaveLength(1)
        expect(result.package.lists[0]?.name).toHaveLength(120)
        expect(result.package.tasks[0]?.title).toHaveLength(500)
        expect(result.package.tasks[0]?.notes).toHaveLength(20_000)
        expect(result.package.tasks[0]?.dueAt).toBeNull()
        expect(result.package.tasks[0]?.steps).toHaveLength(1)
        expect(result.manifest.raw.skipped).toBe(2)
    })

    it('重复运行复用 import-map 且不重复创建；源变化时标记 update', () => {
        const now = new Date('2026-12-20T00:00:00.000Z')
        const first = convertMicrosoftTodo(sampleRaw(), { now, idFactory })
        const second = convertMicrosoftTodo(sampleRaw(), { now, idFactory, existingMap: first.importMap })
        expect(second.plan.lists).toEqual({ create: 0, update: 0, unchanged: 2 })
        expect(second.plan.tasks).toEqual({ create: 0, update: 0, unchanged: 6 })
        expect(second.plan.steps).toEqual({ create: 0, update: 0, unchanged: 2 })
        expect(second.package.tasks.map((task) => task.id)).toEqual(first.package.tasks.map((task) => task.id))
        expect(second.importMap).toEqual(first.importMap)

        const changed = sampleRaw()
        changed.lists[0]!.tasks![0]!.title = '写周报（已更新）'
        const third = convertMicrosoftTodo(changed, { now, idFactory, existingMap: first.importMap })
        expect(third.plan.tasks).toEqual({ create: 0, update: 1, unchanged: 5 })
        const task1 = third.package.tasks.find((task) => task.id === first.package.tasks[0]?.id)
        expect(task1?.title).toBe('写周报（已更新）')
    })

    it('拒绝损坏的 import-map', () => {
        expect(() => normalizeImportMap({ version: 2, source: 'microsoft-todo' })).toThrow(/version=1/)
        expect(() => normalizeImportMap({ version: 1, source: 'other' })).toThrow(/source=microsoft-todo/)
        expect(createEmptyImportMap('acc')).toMatchObject({ account: 'acc', lists: {}, tasks: {} })
    })
})

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json', ...headers },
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

describe('Graph To Do 只读导出骨架', () => {
    it('分页读取清单/任务/checklistItems，429 重试并保留只读鉴权头', async () => {
        const calls: string[] = []
        let retried = false
        const base = 'https://graph.example.test/v1.0'
        const fetchImpl: typeof fetch = async (input, init) => {
            let url: string
            if (input instanceof URL) {
                url = input.toString()
            } else if (typeof input === 'string') {
                url = input
            } else {
                url = input.url
            }
            calls.push(url)
            expect(new Headers(init?.headers).get('authorization')).toBe('Bearer token-1')
            if (url === `${base}/me/todo/lists?$top=100`) {
                return jsonResponse({
                    value: [{ id: 'list/1', displayName: '工作' }],
                    '@odata.nextLink': '/v1.0/me/todo/lists?$top=100&$skiptoken=1',
                })
            }
            if (url.includes('$skiptoken=1')) {
                return jsonResponse({ value: [] })
            }
            if (url.includes('/lists/list%2F1/tasks?$top=100')) {
                if (!retried) {
                    retried = true
                    return jsonResponse({ error: { code: 'TooManyRequests' } }, 429, { 'Retry-After': '0' })
                }
                return jsonResponse({
                    value: [{ id: 'task-1', title: '任务', hasAttachments: true, checklistItems: undefined }],
                })
            }
            if (url.includes('/tasks/task-1/checklistItems')) {
                return jsonResponse({
                    value: [{ id: 'step-1', displayName: '步骤', isChecked: false }],
                })
            }
            if (url.includes('/tasks/task-1/attachments')) {
                return jsonResponse({
                    value: [{ id: 'att-1', name: '文件.txt', contentType: 'text/plain', size: 12 }],
                })
            }
            return jsonResponse({ error: { code: 'notFound', message: url } }, 404)
        }
        const raw = await fetchMicrosoftTodoRaw({
            accessToken: 'token-1',
            fetchImpl,
            baseUrl: base,
            retryDelayMs: 0,
        })
        expect(raw.lists).toHaveLength(1)
        expect(raw.lists[0]?.tasks?.[0]?.checklistItems).toEqual([
            { id: 'step-1', displayName: '步骤', isChecked: false },
        ])
        expect(raw.lists[0]?.tasks?.[0]?.attachments).toEqual([
            { id: 'att-1', name: '文件.txt', contentType: 'text/plain', size: 12 },
        ])
        expect(retried).toBe(true)
        expect(calls.filter((url) => url.includes('checklistItems'))).toHaveLength(1)
        expect(calls.filter((url) => url.includes('attachments'))).toHaveLength(1)
    })

    it('503 重试后成功；缺少 token 时拒绝；跨源 nextLink 被拒绝', async () => {
        let attempts = 0
        const fetch503: typeof fetch = async () => {
            attempts += 1
            if (attempts === 1) {
                return jsonResponse({ error: { code: 'ServiceUnavailable' } }, 503, { 'Retry-After': '0' })
            }
            return jsonResponse({ value: [] })
        }
        const retried = await fetchMicrosoftTodoRaw({
            accessToken: 'token-1',
            fetchImpl: fetch503,
            baseUrl: 'https://graph.example.test/v1.0',
            retryDelayMs: 0,
        })
        expect(retried.lists).toEqual([])
        expect(attempts).toBe(2)

        await expect(fetchMicrosoftTodoRaw({ accessToken: '   ', fetchImpl: fetch })).rejects.toThrow(/token/)
        const fetchImpl: typeof fetch = async () => jsonResponse({
            value: [],
            '@odata.nextLink': 'https://evil.example/next',
        })
        await expect(fetchMicrosoftTodoRaw({
            accessToken: 'token-1',
            fetchImpl,
            baseUrl: 'https://graph.example.test/v1.0',
        })).rejects.toThrow(/非同源/)
    })

    it('分页读取多页任务与 checklistItems，并保留 recurrence / reminder 字段供转换', async () => {
        const base = 'https://graph.example.test/v1.0'
        const fetchImpl: typeof fetch = async (input) => {
            const url = requestUrl(input)
            if (url === `${base}/me/todo/lists?$top=100`) {
                return jsonResponse({ value: [{ id: 'l1', displayName: '工作' }] })
            }
            if (url === `${base}/me/todo/lists/l1/tasks?$top=100`) {
                return jsonResponse({
                    value: [{
                        id: 't1',
                        title: '重复提醒任务',
                        isReminderOn: true,
                        reminderDateTime: { dateTime: '2026-12-10T08:30:00.0000000', timeZone: 'China Standard Time' },
                        recurrence: {
                            pattern: { type: 'weekly', interval: 1, daysOfWeek: ['monday', 'wednesday'] },
                            range: {
                                type: 'endDate',
                                startDate: '2026-12-10',
                                endDate: '2026-12-31',
                                recurrenceTimeZone: 'China Standard Time',
                            },
                        },
                    }],
                    '@odata.nextLink': '/v1.0/me/todo/lists/l1/tasks?$top=100&$skiptoken=2',
                })
            }
            if (url.includes('/lists/l1/tasks?$top=100&$skiptoken=2')) {
                return jsonResponse({ value: [{ id: 't2', title: '第二页任务' }] })
            }
            if (url === `${base}/me/todo/lists/l1/tasks/t1/checklistItems`) {
                return jsonResponse({
                    value: [{ id: 's1', displayName: '第一步', isChecked: false }],
                    '@odata.nextLink': '/v1.0/me/todo/lists/l1/tasks/t1/checklistItems?$skiptoken=2',
                })
            }
            if (url.includes('/tasks/t1/checklistItems?$skiptoken=2')) {
                return jsonResponse({ value: [{ id: 's2', displayName: '第二步', isChecked: true }] })
            }
            if (url === `${base}/me/todo/lists/l1/tasks/t2/checklistItems`) {
                return jsonResponse({ value: [] })
            }
            throw new Error(`unexpected url: ${url}`)
        }
        const progress: MigrationProgressUpdate[] = []
        const raw = await fetchMicrosoftTodoRaw({
            accessToken: 'token-1',
            fetchImpl,
            baseUrl: base,
            onProgress: (update) => progress.push(update),
        })
        expect(raw.lists[0]?.tasks).toHaveLength(2)
        expect(Math.max(...progress.filter((item) => item.stage === 'tasks').map((item) => item.counts?.tasks ?? 0))).toBe(2)
        expect(Math.max(...progress.filter((item) => item.stage === 'steps').map((item) => item.counts?.steps ?? 0))).toBe(2)
        expect(progress.filter((item) => item.stage === 'steps').some((item) => item.counts?.taskTotal === 2)).toBe(true)
        expect(raw.lists[0]?.tasks?.[0]?.recurrence).toMatchObject({
            pattern: { type: 'weekly', daysOfWeek: ['monday', 'wednesday'] },
            range: { type: 'endDate', endDate: '2026-12-31' },
        })
        expect(raw.lists[0]?.tasks?.[0]?.reminderDateTime).toEqual({
            dateTime: '2026-12-10T08:30:00.0000000',
            timeZone: 'China Standard Time',
        })
        expect(raw.lists[0]?.tasks?.[0]?.checklistItems?.map((item) => item.id)).toEqual(['s1', 's2'])
        const converted = convertMicrosoftTodo(raw, {
            now: new Date('2026-12-20T00:00:00.000Z'),
            idFactory,
        })
        expect(converted.reminders).toEqual([
            expect.objectContaining({ sourceListId: 'l1', sourceTaskId: 't1', anchor: 'absolute' }),
        ])
        expect(converted.package.tasks.find((task) => task.title === '重复提醒任务')?.rrule).toContain('FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE')
    })

    it('单次请求超时后自动重试成功，并输出重试进度', async () => {
        const base = 'https://graph.example.test/v1.0'
        const sleeps: number[] = []
        const progress: MigrationProgressUpdate[] = []
        let calls = 0
        const fetchImpl: typeof fetch = async (input, init) => {
            calls += 1
            const url = requestUrl(input)
            if (calls === 1) {
                return await new Promise<Response>((_resolve, reject) => {
                    init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
                })
            }
            if (url === `${base}/me/todo/lists?$top=100`) {
                return jsonResponse({ value: [] })
            }
            throw new Error(`unexpected url: ${url}`)
        }
        const raw = await fetchMicrosoftTodoRaw({
            accessToken: 'secret-token',
            fetchImpl,
            baseUrl: base,
            requestTimeoutMs: 5,
            retryDelayMs: 10,
            maxRetries: 2,
            sleep: async (ms) => {
                sleeps.push(ms)
            },
            onProgress: (update) => progress.push(update),
        })
        expect(raw.lists).toEqual([])
        expect(calls).toBe(2)
        expect(sleeps).toEqual([10])
        expect(progress.some((item) => item.retry?.reason === '请求超时')).toBe(true)
        expect(progress.some((item) => item.stage === 'lists' && item.counts?.lists === 0)).toBe(true)
    })

    it('429 遵守 Retry-After、5xx 指数退避；重试耗尽后报告可重试错误', async () => {
        const base = 'https://graph.example.test/v1.0'
        const sleeps: number[] = []
        let calls = 0
        const fetch429: typeof fetch = async () => {
            calls += 1
            if (calls === 1) {
                return jsonResponse({ error: { code: 'TooManyRequests' } }, 429, { 'Retry-After': '3' })
            }
            return jsonResponse({ value: [] })
        }
        await fetchMicrosoftTodoRaw({
            accessToken: 'secret-token',
            fetchImpl: fetch429,
            baseUrl: base,
            retryDelayMs: 100,
            maxRetryDelayMs: 5000,
            sleep: async (ms) => {
                sleeps.push(ms)
            },
        })
        expect(sleeps).toEqual([3000])

        sleeps.length = 0
        let failCalls = 0
        const fetch5xx: typeof fetch = async () => {
            failCalls += 1
            return jsonResponse({ error: { code: 'InternalServerError' } }, 500)
        }
        const progress: MigrationProgressUpdate[] = []
        const error = await fetchMicrosoftTodoRaw({
            accessToken: 'secret-token',
            fetchImpl: fetch5xx,
            baseUrl: base,
            maxRetries: 2,
            retryDelayMs: 100,
            maxRetryDelayMs: 5000,
            sleep: async (ms) => {
                sleeps.push(ms)
            },
            onProgress: (update) => progress.push(update),
        }).catch((caught: unknown) => caught)
        expect(failCalls).toBe(3)
        expect(sleeps).toEqual([100, 200])
        expect(error).toBeInstanceOf(GraphRequestError)
        expect(error).toMatchObject({
            kind: 'http',
            status: 500,
            retryable: true,
            attempts: 2,
            maxAttempts: 2,
        })
        expect((error as Error).message).toContain('已重试 2 次仍失败')
        expect((error as Error).message).not.toContain('secret-token')
        expect(progress.filter((item) => item.retry).map((item) => item.retry?.reason)).toEqual(['HTTP 500', 'HTTP 500'])
    })

    it('网络错误有界重试；401 / 403 / 400 不可重试直接报错且不泄露 token', async () => {
        const base = 'https://graph.example.test/v1.0'
        const sleeps: number[] = []
        let networkCalls = 0
        const networkFetch: typeof fetch = async () => {
            networkCalls += 1
            throw new TypeError('fetch failed')
        }
        const networkError = await fetchMicrosoftTodoRaw({
            accessToken: 'secret-token',
            fetchImpl: networkFetch,
            baseUrl: base,
            maxRetries: 1,
            retryDelayMs: 50,
            sleep: async (ms) => {
                sleeps.push(ms)
            },
        }).catch((caught: unknown) => caught)
        expect(networkCalls).toBe(2)
        expect(sleeps).toEqual([50])
        expect(networkError).toBeInstanceOf(GraphRequestError)
        expect(networkError).toMatchObject({ kind: 'network', retryable: true, attempts: 1, maxAttempts: 1 })
        expect((networkError as Error).message).not.toContain('secret-token')

        for (const [status, kind] of [[401, 'auth'], [403, 'auth'], [400, 'http']] as const) {
            let calls = 0
            const statusFetch: typeof fetch = async () => {
                calls += 1
                return jsonResponse({ error: { code: 'Denied', error_description: 'sensitive-body' } }, status)
            }
            const statusError = await fetchMicrosoftTodoRaw({
                accessToken: 'secret-token',
                fetchImpl: statusFetch,
                baseUrl: base,
                maxRetries: 3,
                sleep: async () => {
                    throw new Error('不应等待重试')
                },
            }).catch((caught: unknown) => caught)
            expect(calls).toBe(1)
            expect(statusError).toBeInstanceOf(GraphRequestError)
            expect(statusError).toMatchObject({ kind, status, retryable: false, attempts: 0 })
            expect((statusError as Error).message).toContain(`HTTP ${status}`)
            expect((statusError as Error).message).toContain('不可重试')
            expect((statusError as Error).message).not.toContain('secret-token')
            expect((statusError as Error).message).not.toContain('sensitive-body')
        }
    })

    it('重试等待尊重 Retry-After HTTP 日期与 60 秒上限；maxRetries=0 时错误口径一致', async () => {
        const base = 'https://graph.example.test/v1.0'
        const sleeps: number[] = []
        const nowMs = Date.parse('2026-12-23T00:00:00.000Z')
        let calls = 0
        const dateFetch: typeof fetch = async () => {
            calls += 1
            if (calls === 1) {
                return jsonResponse({ error: { code: 'TooManyRequests' } }, 429, {
                    'Retry-After': new Date(nowMs + 5000).toUTCString(),
                })
            }
            return jsonResponse({ value: [] })
        }
        await fetchMicrosoftTodoRaw({
            accessToken: 'secret-token',
            fetchImpl: dateFetch,
            baseUrl: base,
            maxRetries: 1,
            sleep: async (ms) => {
                sleeps.push(ms)
            },
            now: () => nowMs,
        })
        expect(sleeps).toEqual([5000])

        sleeps.length = 0
        let capCalls = 0
        const capFetch: typeof fetch = async () => {
            capCalls += 1
            if (capCalls === 1) {
                return jsonResponse({ error: { code: 'TooManyRequests' } }, 429, { 'Retry-After': '999' })
            }
            return jsonResponse({ value: [] })
        }
        await fetchMicrosoftTodoRaw({
            accessToken: 'secret-token',
            fetchImpl: capFetch,
            baseUrl: base,
            maxRetries: 1,
            retryDelayMs: 100,
            sleep: async (ms) => {
                sleeps.push(ms)
            },
        })
        expect(sleeps).toEqual([60_000])

        let zeroRetryCalls = 0
        const zeroRetryError = await fetchMicrosoftTodoRaw({
            accessToken: 'secret-token',
            fetchImpl: async () => {
                zeroRetryCalls += 1
                return jsonResponse({ error: { code: 'TooManyRequests' } }, 429)
            },
            baseUrl: base,
            maxRetries: 0,
            sleep: async () => {
                throw new Error('maxRetries=0 不应等待重试')
            },
        }).catch((caught: unknown) => caught)
        expect(zeroRetryCalls).toBe(1)
        expect(zeroRetryError).toMatchObject({ kind: 'http', status: 429, retryable: true, attempts: 0, maxAttempts: 0 })
        expect((zeroRetryError as Error).message).toContain('暂时性错误（未自动重试）')
        expect((zeroRetryError as Error).message).not.toContain('不可重试）')
    })

    it('响应体读取阶段也受单次请求超时保护并可重试', async () => {
        const base = 'https://graph.example.test/v1.0'
        const sleeps: number[] = []
        let calls = 0
        const fetchImpl: typeof fetch = async (input, init) => {
            calls += 1
            const url = requestUrl(input)
            if (calls === 1) {
                return {
                    ok: true,
                    status: 200,
                    json: () => new Promise((_resolve, reject) => {
                        init?.signal?.addEventListener('abort', () => reject(new Error('body aborted')))
                    }),
                } as unknown as Response
            }
            if (url === `${base}/me/todo/lists?$top=100`) {
                return jsonResponse({ value: [] })
            }
            throw new Error(`unexpected url: ${url}`)
        }
        const raw = await fetchMicrosoftTodoRaw({
            accessToken: 'secret-token',
            fetchImpl,
            baseUrl: base,
            requestTimeoutMs: 5,
            maxRetries: 1,
            retryDelayMs: 10,
            sleep: async (ms) => {
                sleeps.push(ms)
            },
            onProgress: () => undefined,
        })
        expect(raw.lists).toEqual([])
        expect(calls).toBe(2)
        expect(sleeps).toEqual([10])
    })
})
