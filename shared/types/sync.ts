import type { TaskDto } from './tasks'
import type { TodoListSummary } from './lists'
import type { TagDto } from './tags'

export type SyncEntity = 'task' | 'list' | 'step' | 'tag' | 'list_group' | 'reminder'
export type SyncOpType = 'create' | 'update' | 'delete' | 'restore'

export interface SyncChange {
    seq: number
    entity: SyncEntity
    entityId: string
    op: SyncOpType
    payload: unknown
}

export interface SyncPullResponse {
    cursor: number
    hasMore: boolean
    changes: SyncChange[]
}

export interface SyncSnapshot {
    cursor: number
    lists: TodoListSummary[]
    tasks: TaskDto[]
    tags: TagDto[]
}

export type SyncAction = 'create' | 'update' | 'delete'

export interface SyncOp {
    opId: string
    entity: 'task'
    action: SyncAction
    entityId: string
    baseVersion?: number
    payload?: Record<string, unknown>
}

export type SyncStatus = 'applied' | 'duplicate' | 'conflict' | 'rejected'

export type SyncRejectionCode = 'forbidden' | 'not_found' | 'invalid' | 'other'

export interface SyncOpResult {
    opId: string
    status: SyncStatus
    result?: TaskDto
    message?: string
    /** 拒绝原因分类：权限 / 不存在 / 参数无效 / 其他。 */
    code?: SyncRejectionCode
}

export interface SyncPushResponse {
    results: SyncOpResult[]
}
