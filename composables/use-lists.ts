import type { CreateListGroupInput, CreateListInput, UpdateListGroupInput, UpdateListInput } from '~~/shared/validation/lists'
import type { ListsResponse, TodoListGroup, TodoListSummary } from '~~/shared/types/lists'

interface FetchErrorLike {
    data?: {
        message?: string
        statusMessage?: string
    }
    statusMessage?: string
    message?: string
}

export function apiErrorMessage(error: unknown, fallback = '操作失败，请稍后重试'): string {
    const candidate = error as FetchErrorLike | null
    return candidate?.data?.message
        ?? candidate?.data?.statusMessage
        ?? candidate?.statusMessage
        ?? candidate?.message
        ?? fallback
}

/**
 * 列表与分组的前端状态；侧栏、列表页与列表详情共用同一份缓存。
 */
export function useLists() {
    const groups = useState<TodoListGroup[]>('todo-list-groups', () => [])
    const lists = useState<TodoListSummary[]>('todo-lists', () => [])
    const loaded = useState<boolean>('todo-lists-loaded', () => false)
    const refreshing = useState<boolean>('todo-lists-refreshing', () => false)
    const error = useState<string>('todo-lists-error', () => '')

    const requestFetch = useRequestFetch()

    async function refresh(force = false): Promise<boolean> {
        if (refreshing.value) {
            return false
        }
        if (loaded.value && !force) {
            return true
        }
        refreshing.value = true
        error.value = ''
        try {
            const data = await requestFetch<ListsResponse>('/api/lists')
            groups.value = data.groups
            lists.value = data.lists
            loaded.value = true
            return true
        } catch (cause) {
            if (import.meta.client) {
                const { readLocalLists } = await import('~/lib/offline-read')
                lists.value = await readLocalLists()
                groups.value = []
                loaded.value = true
                error.value = navigator.onLine ? apiErrorMessage(cause) : ''
                return true
            }
            error.value = apiErrorMessage(cause)
            return false
        } finally {
            refreshing.value = false
        }
    }

    async function createList(input: CreateListInput): Promise<TodoListSummary> {
        const created = await requestFetch<TodoListSummary>('/api/lists', { method: 'POST', body: input })
        await refresh(true)
        return created
    }

    async function updateList(id: string, input: UpdateListInput): Promise<TodoListSummary> {
        const updated = await requestFetch<TodoListSummary>(`/api/lists/${id}`, { method: 'PUT', body: input })
        await refresh(true)
        return updated
    }

    async function deleteList(id: string): Promise<void> {
        await requestFetch(`/api/lists/${id}`, { method: 'DELETE' })
        await refresh(true)
    }

    async function restoreList(id: string): Promise<TodoListSummary> {
        const restored = await requestFetch<TodoListSummary>(`/api/lists/${id}/restore`, { method: 'POST' })
        await refresh(true)
        return restored
    }

    async function createGroup(input: CreateListGroupInput): Promise<TodoListGroup> {
        const created = await requestFetch<TodoListGroup>('/api/list-groups', { method: 'POST', body: input })
        await refresh(true)
        return created
    }

    async function updateGroup(id: string, input: UpdateListGroupInput): Promise<TodoListGroup> {
        const updated = await requestFetch<TodoListGroup>(`/api/list-groups/${id}`, { method: 'PUT', body: input })
        await refresh(true)
        return updated
    }

    async function deleteGroup(id: string): Promise<void> {
        await requestFetch(`/api/list-groups/${id}`, { method: 'DELETE' })
        await refresh(true)
    }

    function listById(id: string): TodoListSummary | undefined {
        return lists.value.find((item) => item.id === id)
    }

    return {
        groups,
        lists,
        loaded,
        refreshing,
        error,
        refresh,
        createList,
        updateList,
        deleteList,
        restoreList,
        createGroup,
        updateGroup,
        deleteGroup,
        listById,
    }
}
