import type { TaskSnapshot } from '../ai/snapshot'

export type AssignmentStatus = 'active' | 'completed' | 'rejected' | 'failed' | 'superseded'

/**
 * 指派记录；快照只读，驳回与失败信息按 attempt 保留。
 */
export interface TaskAssignmentDto {
    id: string
    taskId: string
    agentId: string
    attempt: number
    status: AssignmentStatus
    snapshot: TaskSnapshot
    rejectionReason: string | null
    lastError: string | null
    nextRetryAt: string | null
    assignedAt: string
    finishedAt: string | null
}
