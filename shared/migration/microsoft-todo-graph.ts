import type {
    GraphChecklistItem,
    GraphTaskAttachment,
    GraphTodoList,
    GraphTodoTask,
    MicrosoftTodoRawBundle,
} from './microsoft-todo'
import {
    PROGRESS_STAGE_LABELS,
    type MigrationProgressUpdate,
} from './microsoft-todo-progress'

export type GraphErrorKind = 'network' | 'timeout' | 'http' | 'auth' | 'same-origin' | 'invalid'
export type GraphFetchStage = 'lists' | 'tasks' | 'steps' | 'attachments'

export interface GraphRequestErrorOptions {
    stage: GraphFetchStage
    kind: GraphErrorKind
    status?: number
    retryable: boolean
    attempts: number
    maxAttempts: number
    message: string
}

export class GraphRequestError extends Error {
    readonly stage: GraphFetchStage
    readonly kind: GraphErrorKind
    readonly status?: number
    readonly retryable: boolean
    readonly attempts: number
    readonly maxAttempts: number

    constructor(options: GraphRequestErrorOptions) {
        super(options.message)
        this.name = 'GraphRequestError'
        this.stage = options.stage
        this.kind = options.kind
        this.status = options.status
        this.retryable = options.retryable
        this.attempts = options.attempts
        this.maxAttempts = options.maxAttempts
    }
}

export interface FetchMicrosoftTodoRawOptions {
    accessToken: string
    fetchImpl?: typeof fetch
    baseUrl?: string
    maxRetries?: number
    retryDelayMs?: number
    maxRetryDelayMs?: number
    requestTimeoutMs?: number
    sleep?: (ms: number) => Promise<void>
    now?: () => number
    onProgress?: (update: MigrationProgressUpdate) => void
}

interface GraphCollection<T> {
    value?: T[]
    '@odata.nextLink'?: string
}

const DEFAULT_GRAPH_BASE_URL = 'https://graph.microsoft.com/v1.0'
const DEFAULT_RETRY_DELAY_MS = 1000
const DEFAULT_MAX_RETRY_DELAY_MS = 60_000
const DEFAULT_REQUEST_TIMEOUT_MS = 30_000

function defaultSleep(ms: number): Promise<void> {
    if (ms <= 0) {
        return Promise.resolve()
    }
    return new Promise((resolve) => setTimeout(resolve, ms))
}

function resolveGraphUrl(baseUrl: string, target: string): string {
    const base = new URL(baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`)
    let resolved: URL
    if (/^https?:\/\//i.test(target)) {
        resolved = new URL(target)
    } else if (target.startsWith('/')) {
        resolved = new URL(target, base.origin)
    } else {
        resolved = new URL(target, base)
    }
    if (resolved.origin !== base.origin) {
        throw new Error(`拒绝访问非同源 Graph 地址：${resolved.origin}`)
    }
    return resolved.toString()
}

function retryAfterDelayMs(response: Response, maxDelayMs: number, nowMs: number): number | undefined {
    const header = response.headers.get('retry-after')?.trim()
    if (!header) {
        return undefined
    }
    const seconds = Number(header)
    if (Number.isFinite(seconds) && seconds >= 0) {
        return Math.min(seconds * 1000, maxDelayMs)
    }
    const date = Date.parse(header)
    if (Number.isFinite(date)) {
        const delta = Math.max(0, date - nowMs)
        return Math.min(delta, maxDelayMs)
    }
    return undefined
}

function retryDelayFor(
    response: Response | undefined,
    attempt: number,
    baseDelayMs: number,
    maxDelayMs: number,
    nowMs: number,
): number {
    if (response) {
        const retryAfter = retryAfterDelayMs(response, maxDelayMs, nowMs)
        if (retryAfter !== undefined) {
            return retryAfter
        }
    }
    return Math.min(baseDelayMs * (2 ** attempt), maxDelayMs)
}

function isRetryableStatus(status: number): boolean {
    return status === 429 || (status >= 500 && status <= 599)
}

function statusReason(status: number): string {
    return `HTTP ${status}`
}

function createHttpError(stage: GraphFetchStage, status: number, attempt: number, maxRetries: number): GraphRequestError {
    const attempts = attempt
    const label = PROGRESS_STAGE_LABELS[stage]
    if (status === 401) {
        return new GraphRequestError({
            stage,
            kind: 'auth',
            status,
            retryable: false,
            attempts,
            maxAttempts: maxRetries,
            message: `Microsoft Graph 请求失败（阶段：${label}）：HTTP 401，凭据无效或已过期（不可重试）`,
        })
    }
    if (status === 403) {
        return new GraphRequestError({
            stage,
            kind: 'auth',
            status,
            retryable: false,
            attempts,
            maxAttempts: maxRetries,
            message: `Microsoft Graph 请求失败（阶段：${label}）：HTTP 403，权限不足或无权访问（不可重试）`,
        })
    }
    const retryable = isRetryableStatus(status)
    let message = `Microsoft Graph 请求失败（阶段：${label}）：HTTP ${status}（不可重试）`
    if (retryable) {
        message = attempts > 0
            ? `Microsoft Graph 请求失败（阶段：${label}）：HTTP ${status}，已重试 ${attempts} 次仍失败`
            : `Microsoft Graph 请求失败（阶段：${label}）：HTTP ${status}，暂时性错误（未自动重试）`
    }
    return new GraphRequestError({
        stage,
        kind: 'http',
        status,
        retryable,
        attempts,
        maxAttempts: maxRetries,
        message,
    })
}

/**
 * 只读 Graph To Do 导出：分页读取清单、任务、checklistItems 与附件元数据。
 *
 * 单次请求有超时上限；仅对网络错误 / 超时 / 429 / 5xx 做有界重试与退避，401 / 403 等直接报错。
 * accessToken 只用于当前进程内存，不写入文件、日志或错误信息。
 */
export async function fetchMicrosoftTodoRaw(options: FetchMicrosoftTodoRawOptions): Promise<MicrosoftTodoRawBundle> {
    const accessToken = options.accessToken.trim()
    if (!accessToken) {
        throw new Error('缺少 Microsoft Graph access token')
    }
    const fetchImpl = options.fetchImpl ?? fetch
    const baseUrl = (options.baseUrl ?? DEFAULT_GRAPH_BASE_URL).replace(/\/+$/, '')
    const maxRetries = Math.max(0, options.maxRetries ?? 3)
    const baseDelayMs = Math.max(0, options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS)
    const maxDelayMs = Math.max(baseDelayMs, options.maxRetryDelayMs ?? DEFAULT_MAX_RETRY_DELAY_MS)
    const requestTimeoutMs = Math.max(1, options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS)
    const sleep = options.sleep ?? defaultSleep
    const now = options.now ?? Date.now
    const report = (update: MigrationProgressUpdate) => {
        options.onProgress?.(update)
    }
    const counts = {
        lists: 0,
        listIndex: 0,
        listTotal: 0,
        tasks: 0,
        taskIndex: 0,
        taskTotal: 0,
        steps: 0,
        attachments: 0,
        pages: 0,
    }

    const getJson = async <T>(pathOrUrl: string, stage: GraphFetchStage): Promise<T> => {
        let url: string
        try {
            url = resolveGraphUrl(baseUrl, pathOrUrl)
        } catch (error) {
            throw new GraphRequestError({
                stage,
                kind: 'same-origin',
                retryable: false,
                attempts: 0,
                maxAttempts: maxRetries,
                message: error instanceof Error ? error.message : String(error),
            })
        }
        const label = PROGRESS_STAGE_LABELS[stage]
        for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
            const controller = new AbortController()
            const timer = setTimeout(() => controller.abort(), requestTimeoutMs)
            let response: Response | undefined
            let data: unknown
            let failureKind: 'timeout' | 'network' | 'invalid' | null = null
            try {
                try {
                    response = await fetchImpl(url, {
                        headers: {
                            Authorization: `Bearer ${accessToken}`,
                            Accept: 'application/json',
                        },
                        signal: controller.signal,
                    })
                } catch {
                    failureKind = controller.signal.aborted ? 'timeout' : 'network'
                }
                if (!failureKind && response?.ok) {
                    try {
                        data = await response.json()
                    } catch {
                        failureKind = controller.signal.aborted ? 'timeout' : 'invalid'
                    }
                }
            } finally {
                clearTimeout(timer)
            }
            if (failureKind) {
                if (failureKind === 'invalid') {
                    throw new GraphRequestError({
                        stage,
                        kind: 'invalid',
                        retryable: false,
                        attempts: attempt,
                        maxAttempts: maxRetries,
                        message: `Microsoft Graph 响应解析失败（阶段：${label}，不可重试）`,
                    })
                }
                const reason = failureKind === 'timeout' ? '请求超时' : '网络错误'
                if (attempt < maxRetries) {
                    const delayMs = retryDelayFor(undefined, attempt, baseDelayMs, maxDelayMs, now())
                    report({
                        stage,
                        retry: { attempt: attempt + 1, maxAttempts: maxRetries, delayMs, reason },
                    })
                    await sleep(delayMs)
                    continue
                }
                const attempts = attempt
                const retrySuffix = attempts > 0 ? `已重试 ${attempts} 次` : '未自动重试'
                if (failureKind === 'timeout') {
                    throw new GraphRequestError({
                        stage,
                        kind: 'timeout',
                        retryable: true,
                        attempts,
                        maxAttempts: maxRetries,
                        message: `Microsoft Graph 请求超时（阶段：${label}，单次超时 ${requestTimeoutMs}ms，${retrySuffix}）`,
                    })
                }
                throw new GraphRequestError({
                    stage,
                    kind: 'network',
                    retryable: true,
                    attempts,
                    maxAttempts: maxRetries,
                    message: `Microsoft Graph 网络请求失败（阶段：${label}，${retrySuffix}）`,
                })
            }
            if (!response) {
                throw new GraphRequestError({
                    stage,
                    kind: 'network',
                    retryable: true,
                    attempts: attempt,
                    maxAttempts: maxRetries,
                    message: `Microsoft Graph 网络请求失败（阶段：${label}）`,
                })
            }
            if (response.ok) {
                return data as T
            }
            if (isRetryableStatus(response.status) && attempt < maxRetries) {
                const delayMs = retryDelayFor(response, attempt, baseDelayMs, maxDelayMs, now())
                report({
                    stage,
                    retry: {
                        attempt: attempt + 1,
                        maxAttempts: maxRetries,
                        delayMs,
                        reason: statusReason(response.status),
                    },
                })
                await sleep(delayMs)
                continue
            }
            throw createHttpError(stage, response.status, attempt, maxRetries)
        }
        throw new GraphRequestError({
            stage,
            kind: 'network',
            retryable: true,
            attempts: maxRetries,
            maxAttempts: maxRetries,
            message: `Microsoft Graph 请求失败（阶段：${label}，已重试 ${maxRetries} 次仍失败）`,
        })
    }

    const collect = async <T>(
        initialPath: string,
        stage: GraphFetchStage,
        onPage: (pageItems: T[], pageNumber: number) => void,
    ): Promise<T[]> => {
        const items: T[] = []
        let next: string | undefined = initialPath
        let pageNumber = 0
        while (next) {
            const page: GraphCollection<T> = await getJson<GraphCollection<T>>(next, stage)
            pageNumber += 1
            const pageItems = Array.isArray(page.value) ? page.value : []
            items.push(...pageItems)
            onPage(pageItems, pageNumber)
            const nextLink = page['@odata.nextLink']
            next = typeof nextLink === 'string' && nextLink.length > 0 ? nextLink : undefined
        }
        return items
    }

    counts.pages = 0
    report({ stage: 'lists', counts: { lists: 0, pages: 0 }, force: true })
    const lists = await collect<GraphTodoList>('me/todo/lists?$top=100', 'lists', (pageItems, pageNumber) => {
        counts.lists += pageItems.length
        counts.pages = pageNumber
        report({ stage: 'lists', counts: { lists: counts.lists, pages: counts.pages } })
    })
    counts.listTotal = lists.length
    const exportedLists: GraphTodoList[] = []
    const collected: Array<{ encodedListId: string, tasks: GraphTodoTask[] }> = []

    for (let listIndex = 0; listIndex < lists.length; listIndex += 1) {
        const list = lists[listIndex]
        const listId = list?.id?.trim()
        if (!list || !listId) {
            continue
        }
        counts.listIndex = listIndex + 1
        counts.pages = 0
        report({
            stage: 'tasks',
            counts: {
                lists: counts.lists,
                listIndex: counts.listIndex,
                listTotal: counts.listTotal,
                tasks: counts.tasks,
                steps: counts.steps,
                attachments: counts.attachments,
                pages: 0,
            },
            force: listIndex === 0,
        })
        const encodedListId = encodeURIComponent(listId)
        let pageTasks = 0
        const tasks = await collect<GraphTodoTask>(
            `me/todo/lists/${encodedListId}/tasks?$top=100`,
            'tasks',
            (pageItems, pageNumber) => {
                pageTasks += pageItems.length
                counts.pages = pageNumber
                report({
                    stage: 'tasks',
                    counts: {
                        lists: counts.lists,
                        listIndex: counts.listIndex,
                        listTotal: counts.listTotal,
                        tasks: counts.tasks + pageTasks,
                        steps: counts.steps,
                        attachments: counts.attachments,
                        pages: counts.pages,
                    },
                })
            },
        )
        counts.tasks += tasks.length
        collected.push({ encodedListId, tasks })
        exportedLists.push({ ...list, tasks })
    }

    counts.taskTotal = counts.tasks
    counts.taskIndex = 0
    counts.pages = 0
    report({
        stage: 'steps',
        counts: {
            lists: counts.lists,
            listIndex: counts.listIndex,
            listTotal: counts.listTotal,
            tasks: counts.tasks,
            taskIndex: 0,
            taskTotal: counts.taskTotal,
            steps: counts.steps,
            attachments: counts.attachments,
            pages: 0,
        },
        force: true,
    })
    let processedTasks = 0
    for (const entry of collected) {
        for (let taskIndex = 0; taskIndex < entry.tasks.length; taskIndex += 1) {
            const task = entry.tasks[taskIndex]
            processedTasks += 1
            counts.taskIndex = processedTasks
            if (!task) {
                continue
            }
            const taskId = task.id?.trim()
            if (!taskId) {
                continue
            }
            counts.pages = 0
            let pageSteps = 0
            const checklistItems = await collect<GraphChecklistItem>(
                `me/todo/lists/${entry.encodedListId}/tasks/${encodeURIComponent(taskId)}/checklistItems`,
                'steps',
                (pageItems, pageNumber) => {
                    pageSteps += pageItems.length
                    counts.pages = pageNumber
                    report({
                        stage: 'steps',
                        counts: {
                            lists: counts.lists,
                            tasks: counts.tasks,
                            taskIndex: counts.taskIndex,
                            taskTotal: counts.taskTotal,
                            steps: counts.steps + pageSteps,
                            attachments: counts.attachments,
                            pages: counts.pages,
                        },
                    })
                },
            )
            counts.steps += checklistItems.length
            entry.tasks[taskIndex] = { ...task, checklistItems }
            report({
                stage: 'steps',
                counts: {
                    lists: counts.lists,
                    tasks: counts.tasks,
                    taskIndex: counts.taskIndex,
                    taskTotal: counts.taskTotal,
                    steps: counts.steps,
                    attachments: counts.attachments,
                    pages: counts.pages,
                },
            })
        }
    }

    counts.taskIndex = 0
    counts.pages = 0
    report({
        stage: 'attachments',
        counts: {
            lists: counts.lists,
            tasks: counts.tasks,
            taskIndex: 0,
            taskTotal: counts.taskTotal,
            steps: counts.steps,
            attachments: counts.attachments,
            pages: 0,
        },
        force: true,
    })
    processedTasks = 0
    for (const entry of collected) {
        for (let taskIndex = 0; taskIndex < entry.tasks.length; taskIndex += 1) {
            const task = entry.tasks[taskIndex]
            processedTasks += 1
            counts.taskIndex = processedTasks
            if (!task?.hasAttachments) {
                continue
            }
            const taskId = task.id?.trim()
            if (!taskId) {
                continue
            }
            counts.pages = 0
            let pageAttachments = 0
            const attachments = await collect<GraphTaskAttachment>(
                `me/todo/lists/${entry.encodedListId}/tasks/${encodeURIComponent(taskId)}/attachments`,
                'attachments',
                (pageItems, pageNumber) => {
                    pageAttachments += pageItems.length
                    counts.pages = pageNumber
                    report({
                        stage: 'attachments',
                        counts: {
                            lists: counts.lists,
                            tasks: counts.tasks,
                            taskIndex: counts.taskIndex,
                            taskTotal: counts.taskTotal,
                            steps: counts.steps,
                            attachments: counts.attachments + pageAttachments,
                            pages: counts.pages,
                        },
                    })
                },
            )
            counts.attachments += attachments.length
            entry.tasks[taskIndex] = { ...task, attachments }
            report({
                stage: 'attachments',
                counts: {
                    lists: counts.lists,
                    tasks: counts.tasks,
                    taskIndex: counts.taskIndex,
                    taskTotal: counts.taskTotal,
                    steps: counts.steps,
                    attachments: counts.attachments,
                    pages: counts.pages,
                },
            })
        }
    }
    return {
        account: 'me',
        exportedAt: new Date().toISOString(),
        lists: exportedLists,
    }
}
