import type { AiReviewItem } from '~~/shared/types/ai'

/**
 * 待人工验收队列：加载、确认与带原因驳回。
 */
export function useAiReview() {
    const items = ref<AiReviewItem[]>([])
    const loading = ref(false)
    const error = ref('')
    const actionError = ref('')
    const busyTaskId = ref('')
    const requestFetch = useRequestFetch()
    const { refresh: refreshSmartCounts } = useSmartListCounts()

    async function load(): Promise<void> {
        loading.value = true
        error.value = ''
        try {
            items.value = await requestFetch<AiReviewItem[]>('/api/ai/review')
        } catch (cause) {
            error.value = apiErrorMessage(cause)
        } finally {
            loading.value = false
        }
    }

    function removeItem(taskId: string): void {
        items.value = items.value.filter((item) => item.taskId !== taskId)
    }

    async function confirm(taskId: string): Promise<void> {
        if (busyTaskId.value) {
            return
        }
        busyTaskId.value = taskId
        actionError.value = ''
        try {
            await requestFetch(`/api/tasks/${taskId}/confirm`, { method: 'POST' })
            removeItem(taskId)
            await refreshSmartCounts()
        } catch (cause) {
            actionError.value = apiErrorMessage(cause)
        } finally {
            busyTaskId.value = ''
        }
    }

    async function reject(taskId: string, reason: string): Promise<boolean> {
        if (busyTaskId.value) {
            return false
        }
        busyTaskId.value = taskId
        actionError.value = ''
        try {
            await requestFetch(`/api/tasks/${taskId}/reject`, {
                method: 'POST',
                body: { reason },
            })
            removeItem(taskId)
            await refreshSmartCounts()
            return true
        } catch (cause) {
            actionError.value = apiErrorMessage(cause)
            return false
        } finally {
            busyTaskId.value = ''
        }
    }

    return {
        items,
        loading,
        error,
        actionError,
        busyTaskId,
        load,
        confirm,
        reject,
    }
}
