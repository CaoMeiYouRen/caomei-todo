/**
 * MCP server 与 caomei-todo REST API 之间的最小接口。
 *
 * 工具只依赖这个接口，便于 stdio / HTTP 与测试共用同一套实现。
 */

export interface ListTasksQuery {
    status?: string
    listId?: string
    dueBefore?: string
    limit?: number
}

export interface CreateTaskRequest {
    clientRequestId: string
    title: string
    listId?: string
    notes?: string
    dueAt?: string
    scheduledStart?: string
    myDayOn?: string
}

export interface ArtifactInput {
    kind: 'url' | 'file' | 'summary' | 'diff'
    label: string
    location: string
}

export interface UpdateTaskRequest {
    title?: string
    notes?: string
    dueAt?: string
    importance?: number
    artifacts?: ArtifactInput[]
}

export interface CompleteTaskRequest {
    occurrenceAt?: string
}

export interface SearchTasksQuery {
    query: string
    limit?: number
}

export interface AgendaQuery {
    today?: string
}

export interface TodoApi {
    listTasks(query: ListTasksQuery): Promise<unknown>
    createTask(input: CreateTaskRequest): Promise<unknown>
    updateTask(taskId: string, input: UpdateTaskRequest): Promise<unknown>
    completeTask(taskId: string, input: CompleteTaskRequest): Promise<unknown>
    searchTasks(query: SearchTasksQuery): Promise<unknown>
    agenda(query: AgendaQuery): Promise<unknown>
    listsOverview(): Promise<unknown>
}

export class ApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
        readonly code?: string,
    ) {
        super(message)
        this.name = 'ApiError'
    }
}

export interface HttpTodoApiOptions {
    baseUrl: string
    token: string
    fetchImpl?: typeof fetch
}

interface ApiErrorBody {
    message?: string
    statusMessage?: string
    code?: string
}

/** 逐字符去掉尾部斜杠，避免正则回溯（CodeQL js/polynomial-redos）。 */
function trimTrailingSlashes(value: string): string {
    let end = value.length
    while (end > 0 && value.charCodeAt(end - 1) === 47) {
        end -= 1
    }
    return value.slice(0, end)
}

/**
 * 薄客户端：所有调用都走 REST，不接触数据库。
 */
export class HttpTodoApi implements TodoApi {
    private readonly baseUrl: string
    private readonly token: string
    private readonly fetchImpl: typeof fetch

    constructor(options: HttpTodoApiOptions) {
        this.baseUrl = trimTrailingSlashes(options.baseUrl)
        this.token = options.token
        this.fetchImpl = options.fetchImpl ?? fetch
    }

    listTasks(query: ListTasksQuery): Promise<unknown> {
        return this.request('GET', '/api/agent/tasks', { query: toQuery(query) })
    }

    createTask(input: CreateTaskRequest): Promise<unknown> {
        return this.request('POST', '/api/agent/tasks', { body: input })
    }

    updateTask(taskId: string, input: UpdateTaskRequest): Promise<unknown> {
        return this.request('PUT', `/api/agent/tasks/${encodeURIComponent(taskId)}`, { body: input })
    }

    completeTask(taskId: string, input: CompleteTaskRequest): Promise<unknown> {
        return this.request('POST', `/api/agent/tasks/${encodeURIComponent(taskId)}/complete`, { body: input })
    }

    searchTasks(query: SearchTasksQuery): Promise<unknown> {
        return this.request('GET', '/api/agent/tasks/search', { query: toQuery(query) })
    }

    agenda(query: AgendaQuery): Promise<unknown> {
        return this.request('GET', '/api/agent/tasks/agenda', { query: toQuery(query) })
    }

    listsOverview(): Promise<unknown> {
        return this.request('GET', '/api/agent/lists/overview')
    }

    private async request(
        method: string,
        path: string,
        options: { query?: Record<string, string>, body?: unknown } = {},
    ): Promise<unknown> {
        const url = new URL(`${this.baseUrl}${path}`)
        for (const [key, value] of Object.entries(options.query ?? {})) {
            url.searchParams.set(key, value)
        }
        const headers: Record<string, string> = {
            Authorization: `Bearer ${this.token}`,
            Accept: 'application/json',
        }
        const init: RequestInit = { method, headers }
        if (options.body !== undefined) {
            headers['Content-Type'] = 'application/json'
            init.body = JSON.stringify(options.body)
        }

        const response = await this.fetchImpl(url, init)
        if (!response.ok) {
            const body = await response.json().catch(() => ({})) as ApiErrorBody
            throw new ApiError(
                body.message ?? body.statusMessage ?? `请求失败（HTTP ${response.status}）`,
                response.status,
                body.code,
            )
        }
        if (response.status === 204) {
            return null
        }
        return response.json()
    }
}

function toQuery(input: object): Record<string, string> {
    const result: Record<string, string> = {}
    for (const [key, value] of Object.entries(input)) {
        if (value !== undefined && value !== null && value !== '') {
            result[key] = String(value)
        }
    }
    return result
}
