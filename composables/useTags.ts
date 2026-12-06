import type { TagDto } from '~~/shared/types/tags'
import type { CreateTagInput, UpdateTagInput } from '~~/shared/validation/tags'

/**
 * 标签列表共享状态与 CRUD。
 */
export function useTags() {
    const tags = useState<TagDto[]>('tags', () => [])
    const loaded = useState<boolean>('tags-loaded', () => false)
    const loading = useState<boolean>('tags-loading', () => false)
    const requestFetch = useRequestFetch()

    async function refresh(force = false): Promise<void> {
        if (loading.value || (loaded.value && !force)) {
            return
        }
        loading.value = true
        try {
            tags.value = await requestFetch<TagDto[]>('/api/tags')
            loaded.value = true
        } catch {
            // 标签列表失败不阻塞任务详情，保留旧数据。
        } finally {
            loading.value = false
        }
    }

    async function create(input: CreateTagInput): Promise<TagDto> {
        const created = await requestFetch<TagDto>('/api/tags', { method: 'POST', body: input })
        tags.value = tags.value.some((tag) => tag.id === created.id)
            ? tags.value.map((tag) => tag.id === created.id ? created : tag)
            : [...tags.value, created]
        return created
    }

    async function update(id: string, input: UpdateTagInput): Promise<TagDto> {
        const updated = await requestFetch<TagDto>(`/api/tags/${id}`, { method: 'PATCH', body: input })
        tags.value = tags.value.map((tag) => tag.id === id ? updated : tag)
        return updated
    }

    async function remove(id: string): Promise<void> {
        await requestFetch(`/api/tags/${id}`, { method: 'DELETE' })
        tags.value = tags.value.filter((tag) => tag.id !== id)
    }

    async function assignToTask(taskId: string, tagIds: string[]): Promise<TagDto[]> {
        const applied = await requestFetch<TagDto[]>(`/api/tasks/${taskId}/tags`, {
            method: 'PUT',
            body: { tagIds },
        })
        await refresh(true)
        return applied
    }

    function findByName(name: string): TagDto | undefined {
        return tags.value.find((tag) => tag.name === name)
    }

    return { tags, loaded, loading, refresh, create, update, remove, assignToTask, findByName }
}
