export const DEFAULT_TASK_RETURN_PATH = '/lists'

const RETURN_FORBIDDEN_PREFIXES = ['/tasks', '/login', '/register', '/offline']

function parseInternalPath(value: string): URL | null {
    const trimmed = value.trim()
    if (!trimmed || !trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
        return null
    }
    try {
        const url = new URL(trimmed, 'https://caomei-todo.local')
        if (url.origin !== 'https://caomei-todo.local' || url.pathname.startsWith('//') || !url.pathname.startsWith('/')) {
            return null
        }
        return url
    } catch {
        return null
    }
}

function formatInternalUrl(url: URL): string {
    return `${url.pathname}${url.search}${url.hash}`
}

/**
 * 将进入任务详情 / 完整创建时携带的来源路径限制为站内可返回页面。
 * 禁止任务内部路由、认证页与离线页作为返回目标，避免返回循环或把用户带回登录页。
 */
export function normalizeTaskReturnPath(value: unknown, fallback = DEFAULT_TASK_RETURN_PATH): string {
    if (typeof value !== 'string') {
        return fallback
    }
    const url = parseInternalPath(value)
    if (!url) {
        return fallback
    }
    const blocked = RETURN_FORBIDDEN_PREFIXES.some((prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`))
    return blocked ? fallback : formatInternalUrl(url)
}

/** 规范化用于与浏览器历史 `state.back` 比较的站内完整路径。 */
export function normalizeInternalPath(value: unknown): string {
    if (typeof value !== 'string') {
        return ''
    }
    const url = parseInternalPath(value)
    return url ? formatInternalUrl(url) : ''
}

/** 来源页面自身可能带桌面详情 query（?task=）；生成返回地址时去掉它。 */
export function sourcePathFromFullPath(fullPath: string): string {
    const url = parseInternalPath(fullPath)
    if (!url) {
        return fullPath
    }
    url.searchParams.delete('task')
    return formatInternalUrl(url)
}

export function taskDetailLocation(taskId: string, returnTo: string): { path: string, query: { from: string } } {
    return {
        path: `/tasks/${encodeURIComponent(taskId)}`,
        query: { from: normalizeTaskReturnPath(returnTo) },
    }
}

export interface TaskCreateNavigationOptions {
    listId?: string
    myDayOn?: string
    dueAt?: string
    dueTz?: string
    importance?: number
    returnTo: string
}

export function taskCreateLocation(options: TaskCreateNavigationOptions): { path: string, query: Record<string, string> } {
    const query: Record<string, string> = {
        from: normalizeTaskReturnPath(options.returnTo),
    }
    if (options.listId) {
        query.list = options.listId
    }
    if (options.myDayOn) {
        query.myDayOn = options.myDayOn
    }
    if (options.dueAt) {
        query.dueAt = options.dueAt
    }
    if (options.dueTz) {
        query.dueTz = options.dueTz
    }
    if (options.importance === 1) {
        query.importance = '1'
    }
    return { path: '/tasks/new', query }
}

/**
 * 页面内返回按钮与浏览器历史一致：仅当浏览器上一条记录就是目标来源时调用 back；
 * 否则（刷新 / 深链 / 直接打开带 from 的地址）使用 replace，避免新增重复历史或循环。
 */
export function shouldUseHistoryBack(historyBack: unknown, returnTo: string): boolean {
    const target = normalizeTaskReturnPath(returnTo)
    const previous = normalizeInternalPath(historyBack)
    return Boolean(previous) && previous === target
}
