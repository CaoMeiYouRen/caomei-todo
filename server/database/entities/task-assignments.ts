import { EntitySchema } from 'typeorm'

export type AssignmentStatus = 'active' | 'completed' | 'rejected' | 'failed' | 'superseded'

export interface TaskAssignment {
    id: string
    taskId: string
    agentId: string
    attempt: number
    /** 上下文快照 JSON，只追加不更新。 */
    snapshot: string
    status: AssignmentStatus
    rejectionReason: string | null
    lastError: string | null
    nextRetryAt: string | null
    assignedAt: string
    finishedAt: string | null
}

export const TaskAssignmentSchema = new EntitySchema<TaskAssignment>({
    name: 'TaskAssignment',
    tableName: 'task_assignments',
    columns: {
        id: { type: 'text', primary: true },
        taskId: { type: 'text', name: 'task_id' },
        agentId: { type: 'text', name: 'agent_id' },
        attempt: { type: 'integer' },
        snapshot: { type: 'text' },
        status: { type: 'text', default: 'active' },
        rejectionReason: { type: 'text', name: 'rejection_reason', nullable: true },
        lastError: { type: 'text', name: 'last_error', nullable: true },
        nextRetryAt: { type: 'text', name: 'next_retry_at', nullable: true },
        assignedAt: { type: 'text', name: 'assigned_at' },
        finishedAt: { type: 'text', name: 'finished_at', nullable: true },
    },
    indices: [
        { name: 'idx_task_assignments_task', columns: ['taskId', 'attempt'] },
        { name: 'idx_task_assignments_agent', columns: ['agentId', 'status'] },
    ],
    uniques: [
        { name: 'uq_task_assignments_attempt', columns: ['taskId', 'attempt'] },
    ],
})
