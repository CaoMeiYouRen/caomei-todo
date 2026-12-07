import { createError } from 'h3'
import type { DataSource } from 'typeorm'

export interface AgentIdentity {
    id: string
    ownerId: string
}

export interface ActiveAssignment {
    taskId: string
    attempt: number
}

/**
 * 任务属于 owner 且未删除；否则 404。
 */
export async function requireOwnedTask(
    dataSource: DataSource,
    ownerId: string,
    taskId: string,
): Promise<{ id: string }> {
    const rows: Array<{ id: string }> = await dataSource.query(
        `SELECT t.id FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE t.id = ? AND l.owner_id = ? AND t.deleted_at IS NULL AND l.deleted_at IS NULL`,
        [taskId, ownerId],
    )
    const row = rows[0]
    if (!row) {
        throw createError({ statusCode: 404, statusMessage: '任务不存在' })
    }
    return row
}

/**
 * agent 对该任务存在进行中的指派；否则 409。
 */
export async function requireActiveAssignment(
    dataSource: DataSource,
    agent: AgentIdentity,
    taskId: string,
): Promise<ActiveAssignment> {
    const rows: Array<{ task_id: string, attempt: number }> = await dataSource.query(
        `SELECT ta.task_id, ta.attempt
         FROM task_assignments ta
         JOIN tasks t ON t.id = ta.task_id
         JOIN lists l ON l.id = t.list_id
         WHERE ta.task_id = ?
           AND ta.agent_id = ?
           AND ta.status = 'active'
           AND t.status = 'blocked_on_agent'
           AND t.assignee_type = 'agent'
           AND t.assignee_id = ?
           AND t.deleted_at IS NULL
           AND l.owner_id = ?
           AND l.deleted_at IS NULL
         ORDER BY ta.attempt DESC
         LIMIT 1`,
        [taskId, agent.id, agent.id, agent.ownerId],
    )
    const row = rows[0]
    if (!row) {
        throw createError({ statusCode: 409, statusMessage: '任务没有进行中的指派' })
    }
    return { taskId: row.task_id, attempt: Number(row.attempt) }
}
