import type { TaskDto, TaskStepDto } from '~~/shared/types/tasks'
import type { TagDto } from '~~/shared/types/tags'
import type { CreateTaskInput, UpdateTaskInput } from '~~/shared/validation/tasks'
import type { BatchTasksInput } from '~~/shared/validation/batch'

interface TaskMutationPatch extends UpdateTaskInput {
    [key: string]: unknown
}

function replaceTask(tasks: TaskDto[], updated: TaskDto): TaskDto[] {
    return tasks.map((task) => task.id === updated.id ? updated : task)
}

/**
 * 列表页任务状态：加载、创建、完成与刷新列表计数。
 */
export function useTasks(listId: MaybeRefOrGetter<string>) {
    const tasks = ref<TaskDto[]>([])
    const loading = ref(false)
    const error = ref('')
    const requestFetch = useRequestFetch()
    const { refresh: refreshLists } = useLists()
    const { refresh: refreshSmartCounts } = useSmartListCounts()
    const { queueTaskCreate, queueTaskUpdate, queueTaskDelete } = useOfflineSync()

    const listIdValue = computed(() => toValue(listId))
    let loadSeq = 0

    /**
     * 应用本地变更并作废进行中的旧快照加载，避免 SSE 触发的刷新覆盖新状态。
     */
    function applyLocal(next: TaskDto[]): void {
        loadSeq += 1
        loading.value = false
        tasks.value = next
    }

    async function load(): Promise<void> {
        if (!listIdValue.value) {
            return
        }
        const seq = ++loadSeq
        loading.value = true
        error.value = ''
        try {
            const loaded = await requestFetch<TaskDto[]>(`/api/lists/${listIdValue.value}/tasks`)
            if (seq !== loadSeq) {
                return
            }
            tasks.value = loaded
        } catch (cause) {
            if (seq !== loadSeq) {
                return
            }
            if (import.meta.client) {
                const { readLocalTasks } = await import('~/lib/offline-read')
                const localTasks = await readLocalTasks(listIdValue.value)
                if (seq !== loadSeq) {
                    return
                }
                tasks.value = localTasks
                error.value = navigator.onLine ? apiErrorMessage(cause) : ''
            } else {
                error.value = apiErrorMessage(cause)
            }
        } finally {
            if (seq === loadSeq) {
                loading.value = false
            }
        }
    }

    async function create(input: CreateTaskInput | string): Promise<TaskDto> {
        const payload = typeof input === 'string' ? { title: input } : input
        if (import.meta.client && !navigator.onLine) {
            const created = await queueTaskCreate(listIdValue.value, payload)
            applyLocal([...tasks.value, created])
            await Promise.all([refreshLists(true), refreshSmartCounts()])
            return created
        }
        try {
            const created = await requestFetch<TaskDto>(`/api/lists/${listIdValue.value}/tasks`, {
                method: 'POST',
                body: payload,
            })
            applyLocal([...tasks.value, created])
            await Promise.all([refreshLists(true), refreshSmartCounts()])
            return created
        } catch (cause) {
            if (import.meta.client) {
                const created = await queueTaskCreate(listIdValue.value, payload)
                applyLocal([...tasks.value, created])
                await Promise.all([refreshLists(true), refreshSmartCounts()])
                return created
            }
            throw cause
        }
    }

    async function update(taskId: string, patch: TaskMutationPatch): Promise<TaskDto> {
        if (import.meta.client && !navigator.onLine) {
            const updated = await queueTaskUpdate(taskId, patch)
            if (!updated) {
                throw new Error('本地任务不存在，请刷新后重试')
            }
            applyLocal(replaceTask(tasks.value, updated))
            await Promise.all([refreshLists(true), refreshSmartCounts()])
            return updated
        }
        const updated = await requestFetch<TaskDto>(`/api/tasks/${taskId}`, {
            method: 'PUT',
            body: patch,
        })
        applyLocal(replaceTask(tasks.value, updated))
        await Promise.all([refreshLists(true), refreshSmartCounts()])
        return updated
    }

    async function toggle(task: TaskDto): Promise<TaskDto> {
        return update(task.id, { status: task.status === 'done' ? 'todo' : 'done' })
    }

    async function batch(input: BatchTasksInput): Promise<number> {
        if (import.meta.client && !navigator.onLine) {
            throw new Error('离线时暂不支持批量操作')
        }
        const result = await requestFetch<{ updated: number }>('/api/batch/tasks', {
            method: 'POST',
            body: input,
        })
        await Promise.all([load(), refreshLists(true), refreshSmartCounts()])
        return result.updated
    }

    async function reorder(taskIds: string[]): Promise<void> {
        if (import.meta.client && !navigator.onLine) {
            throw new Error('离线时暂不支持拖拽排序')
        }
        await requestFetch(`/api/lists/${listIdValue.value}/reorder`, {
            method: 'POST',
            body: { taskIds },
        })
        await load()
    }

    async function remove(taskId: string): Promise<void> {
        if (import.meta.client && !navigator.onLine) {
            await queueTaskDelete(taskId)
        } else {
            await requestFetch(`/api/tasks/${taskId}`, { method: 'DELETE' })
        }
        applyLocal(tasks.value.filter((task) => task.id !== taskId))
        await Promise.all([refreshLists(true), refreshSmartCounts()])
    }

    function replace(updated: TaskDto): void {
        applyLocal(replaceTask(tasks.value, updated))
    }

    function removeLocal(taskId: string): void {
        applyLocal(tasks.value.filter((task) => task.id !== taskId))
    }

    return {
        tasks,
        loading,
        error,
        load,
        create,
        update,
        toggle,
        batch,
        reorder,
        remove,
        replace,
        removeLocal,
        applyLocal,
    }
}

/**
 * 任务详情：独立页与桌面详情面板共用。
 */
export function useTaskDetail(taskId: MaybeRefOrGetter<string>) {
    const task = ref<TaskDto | null>(null)
    const loading = ref(false)
    const error = ref('')
    const requestFetch = useRequestFetch()
    const { refresh: refreshLists } = useLists()
    const { refresh: refreshSmartCounts } = useSmartListCounts()
    const { queueTaskUpdate, queueTaskDelete } = useOfflineSync()

    const taskIdValue = computed(() => toValue(taskId))

    async function load(): Promise<void> {
        if (!taskIdValue.value) {
            return
        }
        loading.value = true
        error.value = ''
        try {
            task.value = await requestFetch<TaskDto>(`/api/tasks/${taskIdValue.value}`)
        } catch (cause) {
            if (import.meta.client) {
                const { offlineDb } = await import('~/lib/offline-db')
                task.value = (await offlineDb.tasks.get(taskIdValue.value)) ?? null
                error.value = navigator.onLine ? apiErrorMessage(cause) : ''
            } else {
                error.value = apiErrorMessage(cause)
            }
        } finally {
            loading.value = false
        }
    }

    async function update(patch: TaskMutationPatch): Promise<TaskDto> {
        if (import.meta.client && !navigator.onLine) {
            const updated = await queueTaskUpdate(taskIdValue.value, patch)
            if (!updated) {
                throw new Error('本地任务不存在，请刷新后重试')
            }
            task.value = updated
            await Promise.all([refreshLists(true), refreshSmartCounts()])
            return updated
        }
        const updated = await requestFetch<TaskDto>(`/api/tasks/${taskIdValue.value}`, {
            method: 'PUT',
            body: patch,
        })
        task.value = updated
        await Promise.all([refreshLists(true), refreshSmartCounts()])
        return updated
    }

    async function addStep(title: string): Promise<TaskStepDto> {
        const step = await requestFetch<TaskStepDto>(`/api/tasks/${taskIdValue.value}/steps`, {
            method: 'POST',
            body: { title },
        })
        if (task.value) {
            task.value = { ...task.value, steps: [...task.value.steps, step] }
        }
        return step
    }

    async function updateStep(stepId: string, patch: { title?: string, done?: boolean, sortOrder?: number }): Promise<TaskStepDto> {
        const step = await requestFetch<TaskStepDto>(`/api/steps/${stepId}`, {
            method: 'PUT',
            body: patch,
        })
        if (task.value) {
            task.value = {
                ...task.value,
                steps: task.value.steps.map((item) => item.id === step.id ? step : item),
            }
        }
        return step
    }

    async function removeStep(stepId: string): Promise<void> {
        await requestFetch(`/api/steps/${stepId}`, { method: 'DELETE' })
        if (task.value) {
            task.value = {
                ...task.value,
                steps: task.value.steps.filter((item) => item.id !== stepId),
            }
        }
    }

    async function skip(): Promise<TaskDto> {
        const updated = await requestFetch<TaskDto>(`/api/tasks/${taskIdValue.value}/skip`, {
            method: 'POST',
        })
        task.value = updated
        await Promise.all([refreshLists(true), refreshSmartCounts()])
        return updated
    }

    async function setTags(tagIds: string[]): Promise<TagDto[]> {
        const tags = await requestFetch<TagDto[]>(`/api/tasks/${taskIdValue.value}/tags`, {
            method: 'PUT',
            body: { tagIds },
        })
        if (task.value) {
            task.value = { ...task.value, tags }
        }
        return tags
    }

    async function remove(): Promise<void> {
        if (import.meta.client && !navigator.onLine) {
            await queueTaskDelete(taskIdValue.value)
        } else {
            await requestFetch(`/api/tasks/${taskIdValue.value}`, { method: 'DELETE' })
        }
        task.value = null
        await Promise.all([refreshLists(true), refreshSmartCounts()])
    }

    return {
        task,
        loading,
        error,
        load,
        update,
        addStep,
        updateStep,
        removeStep,
        skip,
        setTags,
        remove,
    }
}
