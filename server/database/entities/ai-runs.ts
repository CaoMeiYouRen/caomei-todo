import { EntitySchema } from 'typeorm'

export type AiRunStatus = 'running' | 'succeeded' | 'failed' | 'cancelled'

export interface AiRun {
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

export const AiRunSchema = new EntitySchema<AiRun>({
    name: 'AiRun',
    tableName: 'ai_runs',
    columns: {
        id: { type: 'text', primary: true },
        taskId: { type: 'text', name: 'task_id' },
        agentId: { type: 'text', name: 'agent_id' },
        attempt: { type: 'integer' },
        status: { type: 'text', default: 'running' },
        model: { type: 'text', nullable: true },
        tokensIn: { type: 'integer', name: 'tokens_in', default: 0 },
        tokensOut: { type: 'integer', name: 'tokens_out', default: 0 },
        costUsd: { type: 'real', name: 'cost_usd', default: 0 },
        startedAt: { type: 'text', name: 'started_at' },
        finishedAt: { type: 'text', name: 'finished_at', nullable: true },
        lastError: { type: 'text', name: 'last_error', nullable: true },
    },
    indices: [
        { name: 'idx_ai_runs_task', columns: ['taskId', 'attempt'] },
        { name: 'idx_ai_runs_agent', columns: ['agentId', 'startedAt'] },
    ],
    uniques: [
        { name: 'uq_ai_runs_attempt', columns: ['taskId', 'attempt'] },
    ],
})
