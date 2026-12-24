import Dexie, { type EntityTable } from 'dexie'
import type { TodoListSummary } from '~~/shared/types/lists'
import type { TagDto } from '~~/shared/types/tags'
import type { TaskDto } from '~~/shared/types/tasks'

export interface OutboxEntry {
    opId: string
    entity: 'task'
    action: 'create' | 'update' | 'delete'
    entityId: string
    baseVersion?: number
    payload?: Record<string, unknown>
    /** 任务所属列表，用于按列表清理被拒队列。 */
    listId?: string
    createdAt: string
    attempts?: number
    lastAttemptAt?: string
    lastError?: string
}

export interface OfflineMeta {
    key: string
    value: unknown
}

export interface OfflineConflict {
    opId: string
    taskId: string
    local: unknown
    server: TaskDto
    at: string
}

const database = new Dexie('caomei-todo') as Dexie & {
    lists: EntityTable<TodoListSummary, 'id'>
    tasks: EntityTable<TaskDto, 'id'>
    tags: EntityTable<TagDto, 'id'>
    outbox: EntityTable<OutboxEntry, 'opId'>
    meta: EntityTable<OfflineMeta, 'key'>
}

database.version(1).stores({
    lists: 'id, sortMode',
    tasks: 'id, listId, status, dueAt, myDayOn, importance',
    tags: 'id, name',
    outbox: 'opId, createdAt',
    meta: 'key',
})

export const offlineDb = database

export async function readMeta<T>(key: string, fallback: T): Promise<T> {
    const row = await offlineDb.meta.get(key)
    return (row?.value as T | undefined) ?? fallback
}

export async function writeMeta(key: string, value: unknown): Promise<void> {
    await offlineDb.meta.put({ key, value })
}
