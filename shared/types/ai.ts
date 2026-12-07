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

export type AiRunStatus = 'running' | 'succeeded' | 'failed' | 'cancelled'

/**
 * 一次 agent 运行记录；按 task + attempt 唯一。
 */
export interface AiRunDto {
    id: string
    taskId: string
    agentId: string
    attempt: number
    status: AiRunStatus
    model: string | null
    tokensIn: number
    tokensOut: number
    costUsd: number
    startedAt: string
    finishedAt: string | null
    lastError: string | null
}
