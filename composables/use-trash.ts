import type { TrashResponse } from '~~/shared/types/trash'

const PAGE_SIZE = 20

/**
 * 回收站分页、恢复与清空。
 */
export function useTrash() {
    const data = ref<TrashResponse>({
        tasks: [],
        lists: [],
        totalTasks: 0,
        totalLists: 0,
        limit: PAGE_SIZE,
        offset: 0,
    })
    const loading = ref(false)
    const error = ref('')
    const requestFetch = useRequestFetch()
    const { refresh: refreshLists } = useLists()
    const { refresh: refreshCounts } = useSmartListCounts()

    async function load(offset = data.value.offset): Promise<void> {
        loading.value = true
        error.value = ''
        try {
            data.value = await requestFetch<TrashResponse>('/api/trash', {
                query: { limit: PAGE_SIZE, offset },
            })
        } catch (cause) {
            error.value = apiErrorMessage(cause)
        } finally {
            loading.value = false
        }
    }

    async function refreshWorkspace(): Promise<void> {
        await Promise.all([refreshLists(true), refreshCounts()])
    }

    async function restoreTask(taskId: string): Promise<void> {
        await requestFetch(`/api/tasks/${taskId}/restore`, { method: 'POST' })
        await Promise.all([load(), refreshWorkspace()])
    }

    async function restoreList(listId: string): Promise<void> {
        await requestFetch(`/api/lists/${listId}/restore`, { method: 'POST' })
        await Promise.all([load(), refreshWorkspace()])
    }

    async function clear(): Promise<{ tasks: number, lists: number, tags: number }> {
        const result = await requestFetch<{ tasks: number, lists: number, tags: number }>('/api/trash', {
            method: 'DELETE',
        })
        await Promise.all([load(0), refreshWorkspace()])
        return result
    }

    const total = computed(() => Math.max(data.value.totalTasks, data.value.totalLists))
    const page = computed(() => Math.floor(data.value.offset / PAGE_SIZE) + 1)
    const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

    return {
        data,
        loading,
        error,
        total,
        page,
        pageCount,
        load,
        restoreTask,
        restoreList,
        clear,
    }
}
