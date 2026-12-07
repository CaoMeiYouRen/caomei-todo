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

export type ArtifactKind = 'url' | 'file' | 'summary' | 'diff'

/**
 * 任务产出物；url 只存引用，file 只能引用 ARTIFACTS_DIR 内的相对路径。
 */
export interface TaskArtifactDto {
    id: string
    taskId: string
    aiRunId: string | null
    kind: ArtifactKind
    label: string
    location: string
    metadata: Record<string, unknown> | null
    createdAt: string
}

/**
 * 待验收队列条目；包含任务、agent、attempt、产出物与成本。
 */
export interface AiReviewItem {
    taskId: string
    title: string
    notes: string | null
    agentId: string
    agentName: string
    attempt: number
    snapshot: TaskSnapshot
    artifacts: TaskArtifactDto[]
    costUsd: number
    lastError: string | null
    updatedAt: string
}

export interface AuditLogDto {
    id: string
    actorType: 'user' | 'agent' | 'system'
    actorId: string | null
    actorName: string | null
    action: string
    entity: string
    entityId: string | null
    at: string
    meta: Record<string, unknown> | null
}
