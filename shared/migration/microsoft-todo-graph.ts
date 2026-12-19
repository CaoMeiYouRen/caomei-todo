import type {
    GraphChecklistItem,
    GraphTaskAttachment,
    GraphTodoList,
    GraphTodoTask,
    MicrosoftTodoRawBundle,
} from './microsoft-todo'

export interface FetchMicrosoftTodoRawOptions {
    accessToken: string
    fetchImpl?: typeof fetch
    baseUrl?: string
    maxRetries?: number
    retryDelayMs?: number
}

interface GraphCollection<T> {
    value?: T[]
    '@odata.nextLink'?: string
}

const DEFAULT_GRAPH_BASE_URL = 'https://graph.microsoft.com/v1.0'
const DEFAULT_RETRY_DELAY_MS = 1000

function sleep(ms: number): Promise<void> {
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

function retryDelayMs(response: Response, attempt: number, baseDelayMs: number): number {
    const header = response.headers.get('retry-after')
    const seconds = header ? Number(header) : Number.NaN
    if (Number.isFinite(seconds) && seconds >= 0) {
        return Math.min(seconds * 1000, 60_000)
    }
    return baseDelayMs * (2 ** attempt)
}

/**
 * 只读 Graph To Do 导出骨架：分页读取清单、任务与 checklistItems。
 *
 * 不处理 OAuth 登录与附件下载；accessToken 由用户/本机临时提供，CLI 不落盘。
 */
export async function fetchMicrosoftTodoRaw(options: FetchMicrosoftTodoRawOptions): Promise<MicrosoftTodoRawBundle> {
    const accessToken = options.accessToken.trim()
    if (!accessToken) {
        throw new Error('缺少 Microsoft Graph access token')
    }
    const fetchImpl = options.fetchImpl ?? fetch
    const baseUrl = (options.baseUrl ?? DEFAULT_GRAPH_BASE_URL).replace(/\/+$/, '')
    const maxRetries = options.maxRetries ?? 3
    const baseDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS

    const getJson = async <T>(pathOrUrl: string): Promise<T> => {
        const url = resolveGraphUrl(baseUrl, pathOrUrl)
        for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
            const response = await fetchImpl(url, {
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    Accept: 'application/json',
                },
            })
            if (response.ok) {
                return await response.json() as T
            }
            if ((response.status === 429 || response.status === 503) && attempt < maxRetries) {
                await sleep(retryDelayMs(response, attempt, baseDelayMs))
                continue
            }
            throw new Error(`Microsoft Graph 请求失败：HTTP ${response.status}（${url}）`)
        }
        throw new Error(`Microsoft Graph 请求失败：重试耗尽（${url}）`)
    }

    const collect = async <T>(initialPath: string): Promise<T[]> => {
        const items: T[] = []
        let next: string | undefined = initialPath
        while (next) {
            const page: GraphCollection<T> = await getJson<GraphCollection<T>>(next)
            if (Array.isArray(page.value)) {
                items.push(...page.value)
            }
            const nextLink = page['@odata.nextLink']
            next = typeof nextLink === 'string' && nextLink.length > 0 ? nextLink : undefined
        }
        return items
    }

    const lists = await collect<GraphTodoList>('me/todo/lists?$top=100')
    const exportedLists: GraphTodoList[] = []
    for (const list of lists) {
        const listId = list.id?.trim()
        if (!listId) {
            continue
        }
        const encodedListId = encodeURIComponent(listId)
        const tasks = await collect<GraphTodoTask>(`me/todo/lists/${encodedListId}/tasks?$top=100`)
        const exportedTasks: GraphTodoTask[] = []
        for (const task of tasks) {
            const taskId = task.id?.trim()
            if (!taskId) {
                exportedTasks.push(task)
                continue
            }
            const checklistItems = await collect<GraphChecklistItem>(
                `me/todo/lists/${encodedListId}/tasks/${encodeURIComponent(taskId)}/checklistItems`,
            )
            const attachments = task.hasAttachments
                ? await collect<GraphTaskAttachment>(
                    `me/todo/lists/${encodedListId}/tasks/${encodeURIComponent(taskId)}/attachments`,
                )
                : undefined
            exportedTasks.push({ ...task, checklistItems, ...(attachments ? { attachments } : {}) })
        }
        exportedLists.push({ ...list, tasks: exportedTasks })
    }
    return {
        account: 'me',
        exportedAt: new Date().toISOString(),
        lists: exportedLists,
    }
}
