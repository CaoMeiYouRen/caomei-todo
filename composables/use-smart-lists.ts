import { useAuth } from './use-auth'
import type { SmartListCounts, SmartListKey, SmartTaskDto } from '~~/shared/types/smart-lists'
import type { TaskDto } from '~~/shared/types/tasks'
import type { UpdateTaskInput } from '~~/shared/validation/tasks'
import { localDateKey } from '~~/shared/utils/dates'


const emptyCounts: SmartListCounts = {
    myDay: 0,
    important: 0,
    planned: 0,
    assigned: 0,
    all: 0,
    completed: 0,
}

/**
 * 侧栏智能清单计数；所有组件共享同一份状态。
 */
export function useSmartListCounts() {
    const counts = useState<SmartListCounts>('smart-list-counts', () => ({ ...emptyCounts }))
    const loading = useState<boolean>('smart-list-counts-loading', () => false)
    const requestFetch = useRequestFetch()
    const { user } = useAuth()

    async function refresh(): Promise<void> {
        if (loading.value) {
            return
        }
        loading.value = true
        try {
            counts.value = await requestFetch<SmartListCounts>('/api/smart-lists', {
                query: { today: localDateKey() },
            })
        } catch {
            if (import.meta.client) {
                const { readLocalSmartCounts } = await import('~/lib/offline-read')
                counts.value = await readLocalSmartCounts(localDateKey(), user.value?.id)
            }
        } finally {
            loading.value = false
        }
    }

    return { counts, loading, refresh }
}

/**
 * 智能清单任务列表；视图切换时重新查询。
 */
export function useSmartTasks(view: MaybeRefOrGetter<SmartListKey>) {
    const tasks = ref<SmartTaskDto[]>([])
    const loading = ref(false)
    const error = ref('')
    const requestFetch = useRequestFetch()
    const { user } = useAuth()
    const { refresh: refreshCounts } = useSmartListCounts()
    const { refresh: refreshLists } = useLists()

    const viewValue = computed(() => toValue(view))

    async function load(): Promise<void> {
        loading.value = true
        error.value = ''
        try {
            tasks.value = await requestFetch<SmartTaskDto[]>(`/api/smart-lists/${viewValue.value}`, {
                query: { today: localDateKey() },
            })
        } catch (cause) {
            if (import.meta.client) {
                const { readLocalSmartTasks } = await import('~/lib/offline-read')
                tasks.value = await readLocalSmartTasks(viewValue.value, localDateKey(), user.value?.id)
                error.value = navigator.onLine ? apiErrorMessage(cause) : ''
            } else {
                error.value = apiErrorMessage(cause)
            }
        } finally {
            loading.value = false
        }
    }

    async function patch(taskId: string, input: UpdateTaskInput): Promise<SmartTaskDto> {
        const updated = await requestFetch<TaskDto>(`/api/tasks/${taskId}`, {
            method: 'PUT',
            body: input,
        })
        const existing = tasks.value.find((task) => task.id === taskId)
        const enriched: SmartTaskDto = {
            ...updated,
            listName: existing?.listName ?? '',
            listIcon: existing?.listIcon ?? null,
            listColor: existing?.listColor ?? null,
        }
        tasks.value = tasks.value.map((task) => task.id === taskId ? enriched : task)
        await Promise.all([refreshLists(true), refreshCounts()])
        return enriched
    }

    async function toggle(task: SmartTaskDto): Promise<SmartTaskDto> {
        return patch(task.id, { status: task.status === 'done' ? 'todo' : 'done' })
    }

    async function remove(taskId: string): Promise<void> {
        await requestFetch(`/api/tasks/${taskId}`, { method: 'DELETE' })
        tasks.value = tasks.value.filter((task) => task.id !== taskId)
        await Promise.all([refreshLists(true), refreshCounts()])
    }

    function replace(updated: SmartTaskDto): void {
        tasks.value = tasks.value.map((task) => task.id === updated.id
            ? { ...updated, listName: updated.listName || task.listName, listIcon: updated.listIcon ?? task.listIcon, listColor: updated.listColor ?? task.listColor }
            : task)
    }

    function removeLocal(taskId: string): void {
        tasks.value = tasks.value.filter((task) => task.id !== taskId)
    }

    return { tasks, loading, error, load, patch, toggle, remove, replace, removeLocal }
}
