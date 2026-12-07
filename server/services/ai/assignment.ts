import { createError } from 'h3'
import type { DataSource, EntityManager } from 'typeorm'
import { buildTaskSnapshot, type SnapshotAcceptance, type TaskSnapshot } from '../../../shared/ai/snapshot'
import type { TaskAssignmentDto } from '../../../shared/types/ai'
import type { TaskDto } from '../../../shared/types/tasks'
import type { AssignTaskInput, RejectTaskInput } from '../../../shared/validation/ai'
import { uuidv7 } from '../../utils/id'
import { getTask } from '../tasks'
import { logChange } from '../sync/change-log'
import type { AgentRow } from '../agents'
import type { AssignmentStatus, TaskAssignment } from '../../database/entities/task-assignments'
import { assertBudgetAvailable } from './cost'

interface AssignmentRow {
    id: string
    task_id: string
    agent_id: string
    attempt: number
    snapshot: string
    status: AssignmentStatus
    rejection_reason: string | null
    last_error: string | null
    next_retry_at: string | null
    assigned_at: string
    finished_at: string | null
}

function conflict(message: string): never {
    throw createError({ statusCode: 409, statusMessage: message })
}

function badRequest(message: string): never {
    throw createError({ statusCode: 400, statusMessage: message })
}

function nowIso(): string {
    return new Date().toISOString()
}

function mapAssignment(row: AssignmentRow): TaskAssignmentDto {
    return {
        id: row.id,
        taskId: row.task_id,
        agentId: row.agent_id,
        attempt: Number(row.attempt),
        status: row.status,
        snapshot: JSON.parse(row.snapshot) as TaskSnapshot,
        rejectionReason: row.rejection_reason,
        lastError: row.last_error,
        nextRetryAt: row.next_retry_at,
        assignedAt: row.assigned_at,
        finishedAt: row.finished_at,
    }
}

async function selectAgent(dataSource: DataSource, ownerId: string, agentId: string): Promise<AgentRow> {
    const rows: AgentRow[] = await dataSource.query(
        `SELECT id, owner_id, name, token_hash, scopes, monthly_budget_usd, enabled, last_used_at, created_at, updated_at, deleted_at
         FROM agents
         WHERE id = ? AND owner_id = ? AND deleted_at IS NULL`,
        [agentId, ownerId],
    )
    const row = rows[0]
    if (!row) {
        throw createError({ statusCode: 404, statusMessage: 'Agent 不存在' })
    }
    if (!row.enabled) {
        badRequest('Agent 已禁用')
    }
    return row
}

async function selectLatestAssignment(
    dataSource: DataSource | EntityManager,
    taskId: string,
): Promise<AssignmentRow | null> {
    const rows: AssignmentRow[] = await dataSource.query(
        `SELECT id, task_id, agent_id, attempt, snapshot, status, rejection_reason, last_error, next_retry_at, assigned_at, finished_at
         FROM task_assignments
         WHERE task_id = ?
         ORDER BY attempt DESC
         LIMIT 1`,
        [taskId],
    )
    return rows[0] ?? null
}

async function insertAssignment(
    dataSource: DataSource | EntityManager,
    input: {
        taskId: string
        agentId: string
        attempt: number
        snapshot: TaskSnapshot | string
        status?: AssignmentStatus
        rejectionReason?: string | null
        assignedAt: string
    },
): Promise<string> {
    const id = uuidv7()
    const snapshot = typeof input.snapshot === 'string' ? input.snapshot : JSON.stringify(input.snapshot)
    await dataSource.query(
        `INSERT INTO task_assignments (id, task_id, agent_id, attempt, snapshot, status, rejection_reason, last_error, next_retry_at, assigned_at, finished_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, NULL)`,
        [id, input.taskId, input.agentId, input.attempt, snapshot, input.status ?? 'active', input.rejectionReason ?? null, input.assignedAt],
    )
    return id
}

async function setTaskAssigned(
    dataSource: DataSource | EntityManager,
    taskId: string,
    agentId: string,
): Promise<void> {
    await dataSource.query(
        `UPDATE tasks
         SET status = 'blocked_on_agent', assignee_type = 'agent', assignee_id = ?, updated_at = ?, version = version + 1
         WHERE id = ? AND deleted_at IS NULL`,
        [agentId, nowIso(), taskId],
    )
}

function snapshotFromTask(task: TaskDto, acceptance?: SnapshotAcceptance[]): TaskSnapshot {
    return buildTaskSnapshot({
        title: task.title,
        notes: task.notes,
        steps: task.steps.map((step) => ({ title: step.title })),
        acceptance,
    })
}

async function logTaskUpdate(dataSource: DataSource, ownerId: string, taskId: string): Promise<void> {
    const task = await getTask(dataSource, ownerId, taskId)
    await logChange(dataSource, {
        entity: 'task',
        entityId: taskId,
        op: 'update',
        actorId: ownerId,
        payload: task,
    })
}

/**
 * 首次指派：todo → blocked_on_agent，写入 attempt 1 的快照。
 */
export async function assignTask(
    dataSource: DataSource,
    ownerId: string,
    taskId: string,
    input: AssignTaskInput,
): Promise<TaskAssignmentDto> {
    const task = await getTask(dataSource, ownerId, taskId)
    if (task.status !== 'todo') {
        conflict('只有 todo 状态的任务可以指派')
    }
    await selectAgent(dataSource, ownerId, input.agentId)
    await assertBudgetAvailable(dataSource, ownerId, input.agentId)
    const existing = await selectLatestAssignment(dataSource, taskId)
    if (existing) {
        conflict('任务已经指派过，请使用重新指派')
    }

    const snapshot = snapshotFromTask(task, input.acceptance)
    const assignmentId = await dataSource.transaction(async (manager) => {
        const id = await insertAssignment(manager, {
            taskId,
            agentId: input.agentId,
            attempt: 1,
            snapshot,
            assignedAt: nowIso(),
        })
        await setTaskAssigned(manager, taskId, input.agentId)
        return id
    })
    await logTaskUpdate(dataSource, ownerId, taskId)

    const created: TaskAssignment[] = await dataSource.query(
        'SELECT * FROM task_assignments WHERE id = ?',
        [assignmentId],
    )
    return mapAssignment(created[0] as unknown as AssignmentRow)
}

/**
 * 重新指派：当前指派标记 superseded，生成新 attempt 与快照。
 */
export async function reassignTask(
    dataSource: DataSource,
    ownerId: string,
    taskId: string,
    input: AssignTaskInput,
): Promise<TaskAssignmentDto> {
    const task = await getTask(dataSource, ownerId, taskId)
    if (task.status !== 'blocked_on_agent' && task.status !== 'awaiting_human') {
        conflict('只有 blocked_on_agent 或 awaiting_human 的任务可以重新指派')
    }
    await selectAgent(dataSource, ownerId, input.agentId)
    await assertBudgetAvailable(dataSource, ownerId, input.agentId)
    const latest = await selectLatestAssignment(dataSource, taskId)
    if (!latest) {
        conflict('任务尚未指派')
    }

    const snapshot = snapshotFromTask(task, input.acceptance)
    const assignmentId = await dataSource.transaction(async (manager) => {
        await manager.query(
            `UPDATE task_assignments SET status = 'superseded', finished_at = ?
             WHERE id = ? AND status = 'active'`,
            [nowIso(), latest.id],
        )
        const id = await insertAssignment(manager, {
            taskId,
            agentId: input.agentId,
            attempt: Number(latest.attempt) + 1,
            snapshot,
            assignedAt: nowIso(),
        })
        await setTaskAssigned(manager, taskId, input.agentId)
        return id
    })
    await logTaskUpdate(dataSource, ownerId, taskId)

    const created: TaskAssignment[] = await dataSource.query(
        'SELECT * FROM task_assignments WHERE id = ?',
        [assignmentId],
    )
    return mapAssignment(created[0] as unknown as AssignmentRow)
}

/**
 * 驳回：标记当前指派 rejected，回到 blocked_on_agent，并生成同快照的新 attempt。
 */
export async function rejectTask(
    dataSource: DataSource,
    ownerId: string,
    taskId: string,
    input: RejectTaskInput,
): Promise<TaskAssignmentDto> {
    const task = await getTask(dataSource, ownerId, taskId)
    if (task.status !== 'awaiting_human') {
        conflict('只有 awaiting_human 的任务可以驳回')
    }
    const latest = await selectLatestAssignment(dataSource, taskId)
    if (!latest) {
        conflict('任务没有可驳回的指派')
    }

    const now = nowIso()
    const assignmentId = await dataSource.transaction(async (manager) => {
        await manager.query(
            `UPDATE task_assignments
             SET status = 'rejected', rejection_reason = ?, finished_at = ?
             WHERE id = ?`,
            [input.reason, now, latest.id],
        )
        const id = await insertAssignment(manager, {
            taskId,
            agentId: latest.agent_id,
            attempt: Number(latest.attempt) + 1,
            snapshot: latest.snapshot,
            assignedAt: now,
        })
        await setTaskAssigned(manager, taskId, latest.agent_id)
        return id
    })
    await logTaskUpdate(dataSource, ownerId, taskId)

    const created: TaskAssignment[] = await dataSource.query(
        'SELECT * FROM task_assignments WHERE id = ?',
        [assignmentId],
    )
    return mapAssignment(created[0] as unknown as AssignmentRow)
}
