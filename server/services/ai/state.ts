import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import type { TaskAssignmentDto } from '../../../shared/types/ai'
import type { TaskDto, TaskStatus } from '../../../shared/types/tasks'
import type { AssignmentStatus } from '../../database/entities/task-assignments'
import { uuidv7 } from '../../utils/id'
import { getTask } from '../tasks'
import { logChange } from '../sync/change-log'
import { recordShareTaskEvent } from '../share-notifications'
import { recordTaskActivity } from '../lists/activity'

export type TransitionActor = 'human' | 'agent' | 'system'

/** 失败重试上限；达到后转 awaiting_human。 */
export const MAX_ASSIGNMENT_ATTEMPTS = 3
/** 第一次失败后 30 秒重试，之后按 2 倍退避。 */
export const RETRY_BASE_MS = 30_000

const HUMAN_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
    todo: ['doing', 'blocked_on_agent', 'done', 'cancelled'],
    doing: ['todo', 'done', 'cancelled'],
    blocked_on_agent: ['awaiting_human', 'todo', 'cancelled'],
    awaiting_human: ['done', 'todo', 'cancelled', 'blocked_on_agent'],
    done: ['todo', 'cancelled'],
    cancelled: ['todo'],
}

interface TaskStateRow {
    id: string
    list_id: string
    status: TaskStatus
    assignee_type: string | null
    assignee_id: string | null
}

interface RetryRow {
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

/**
 * 集中校验状态迁移；agent 只允许 blocked_on_agent → awaiting_human。
 */
export function assertTransition(from: TaskStatus, to: TaskStatus, actor: TransitionActor): void {
    if (actor === 'agent') {
        if (from !== 'blocked_on_agent' || to !== 'awaiting_human') {
            throw createError({
                statusCode: 409,
                statusMessage: `agent 不能把任务从 ${from} 迁移到 ${to}`,
            })
        }
        return
    }
    if (from === to) {
        return
    }
    const allowed = HUMAN_TRANSITIONS[from] ?? []
    if (!allowed.includes(to)) {
        throw createError({
            statusCode: 409,
            statusMessage: `不允许从 ${from} 迁移到 ${to}`,
        })
    }
}

/**
 * 失败退避：attempt 1 → +30s，attempt 2 → +60s，依此类推。
 */
export function computeRetryAt(attempt: number, now: Date = new Date()): string {
    const multiplier = 2 ** Math.max(attempt - 1, 0)
    return new Date(now.getTime() + RETRY_BASE_MS * multiplier).toISOString()
}

function nowIso(): string {
    return new Date().toISOString()
}

function mapAssignment(row: RetryRow): TaskAssignmentDto {
    return {
        id: row.id,
        taskId: row.task_id,
        agentId: row.agent_id,
        attempt: Number(row.attempt),
        status: row.status,
        snapshot: JSON.parse(row.snapshot),
        rejectionReason: row.rejection_reason,
        lastError: row.last_error,
        nextRetryAt: row.next_retry_at,
        assignedAt: row.assigned_at,
        finishedAt: row.finished_at,
    }
}

async function selectTaskState(dataSource: DataSource, ownerId: string, taskId: string): Promise<TaskStateRow> {
    const rows: TaskStateRow[] = await dataSource.query(
        `SELECT t.id, t.list_id, t.status, t.assignee_type, t.assignee_id
         FROM tasks t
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

async function selectLatestActiveAssignment(dataSource: DataSource, taskId: string): Promise<RetryRow | null> {
    const rows: RetryRow[] = await dataSource.query(
        `SELECT id, task_id, agent_id, attempt, snapshot, status, rejection_reason, last_error, next_retry_at, assigned_at, finished_at
         FROM task_assignments
         WHERE task_id = ? AND status = 'active'
         ORDER BY attempt DESC
         LIMIT 1`,
        [taskId],
    )
    return rows[0] ?? null
}

async function selectLatestAssignment(dataSource: DataSource, taskId: string): Promise<RetryRow | null> {
    const rows: RetryRow[] = await dataSource.query(
        `SELECT id, task_id, agent_id, attempt, snapshot, status, rejection_reason, last_error, next_retry_at, assigned_at, finished_at
         FROM task_assignments
         WHERE task_id = ?
         ORDER BY attempt DESC
         LIMIT 1`,
        [taskId],
    )
    return rows[0] ?? null
}

async function selectAssignmentById(dataSource: DataSource, id: string): Promise<RetryRow> {
    const rows: RetryRow[] = await dataSource.query(
        `SELECT id, task_id, agent_id, attempt, snapshot, status, rejection_reason, last_error, next_retry_at, assigned_at, finished_at
         FROM task_assignments WHERE id = ?`,
        [id],
    )
    const row = rows[0]
    if (!row) {
        throw createError({ statusCode: 404, statusMessage: '指派记录不存在' })
    }
    return row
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
 * agent 提交完成：blocked_on_agent → awaiting_human；不能直接 done。
 */
export async function completeAssignment(
    dataSource: DataSource,
    agent: { id: string, ownerId: string },
    taskId: string,
): Promise<{ assignment: TaskAssignmentDto, task: TaskDto }> {
    const task = await selectTaskState(dataSource, agent.ownerId, taskId)
    if (task.assignee_type !== 'agent' || task.assignee_id !== agent.id) {
        throw createError({ statusCode: 404, statusMessage: '任务未指派给该 agent' })
    }
    assertTransition(task.status, 'awaiting_human', 'agent')

    const assignment = await selectLatestActiveAssignment(dataSource, taskId)
    if (!assignment || assignment.agent_id !== agent.id) {
        throw createError({ statusCode: 409, statusMessage: '任务没有进行中的指派' })
    }

    await dataSource.query(
        `UPDATE tasks SET status = 'awaiting_human', updated_at = ?, version = version + 1
         WHERE id = ? AND deleted_at IS NULL`,
        [nowIso(), taskId],
    )
    await logTaskUpdate(dataSource, agent.ownerId, taskId)

    const refreshedTask = await getTask(dataSource, agent.ownerId, taskId)
    return { assignment: mapAssignment(assignment), task: refreshedTask }
}

/**
 * 人类确认验收：awaiting_human → done，并结束当前指派。
 */
export async function confirmAssignment(
    dataSource: DataSource,
    ownerId: string,
    taskId: string,
): Promise<{ assignment: TaskAssignmentDto, task: TaskDto }> {
    const task = await selectTaskState(dataSource, ownerId, taskId)
    assertTransition(task.status, 'done', 'human')

    const assignment = await selectLatestAssignment(dataSource, taskId)
    if (!assignment) {
        throw createError({ statusCode: 409, statusMessage: '任务没有进行中的指派' })
    }

    const now = nowIso()
    await dataSource.transaction(async (manager) => {
        await manager.query(
            `UPDATE task_assignments SET status = 'completed', finished_at = ?
             WHERE id = ?`,
            [now, assignment.id],
        )
        await manager.query(
            `UPDATE tasks
             SET status = 'done', completed_at = COALESCE(completed_at, ?), updated_at = ?, version = version + 1
             WHERE id = ? AND deleted_at IS NULL`,
            [now, now, taskId],
        )
    })
    await logTaskUpdate(dataSource, ownerId, taskId)
    await recordShareTaskEvent(dataSource, {
        listId: task.list_id,
        taskId,
        actorId: ownerId,
        action: 'complete',
    })
    await recordTaskActivity(dataSource, {
        actorId: ownerId,
        listId: task.list_id,
        taskId,
        action: 'task_complete',
    })

    const refreshedTask = await getTask(dataSource, ownerId, taskId)
    const refreshedAssignment = await selectAssignmentById(dataSource, assignment.id)
    return { assignment: mapAssignment(refreshedAssignment), task: refreshedTask }
}

/**
 * agent 报告失败：未达上限按退避生成新 attempt；达到上限转 awaiting_human。
 */
export async function failAssignment(
    dataSource: DataSource,
    agent: { id: string, ownerId: string },
    taskId: string,
    error: string,
    options: { maxAttempts?: number, now?: Date } = {},
): Promise<{ assignment: TaskAssignmentDto, task: TaskDto, exhausted: boolean }> {
    const now = options.now ?? new Date()
    const maxAttempts = options.maxAttempts ?? MAX_ASSIGNMENT_ATTEMPTS
    const reason = error.trim() || 'agent 执行失败'

    const task = await selectTaskState(dataSource, agent.ownerId, taskId)
    if (task.assignee_type !== 'agent' || task.assignee_id !== agent.id) {
        throw createError({ statusCode: 404, statusMessage: '任务未指派给该 agent' })
    }
    if (task.status !== 'blocked_on_agent') {
        throw createError({ statusCode: 409, statusMessage: '只有 blocked_on_agent 的任务可以报告失败' })
    }

    const assignment = await selectLatestActiveAssignment(dataSource, taskId)
    if (!assignment || assignment.agent_id !== agent.id) {
        throw createError({ statusCode: 409, statusMessage: '任务没有进行中的指派' })
    }

    const exhausted = Number(assignment.attempt) >= maxAttempts
    const assignmentId = await dataSource.transaction(async (manager) => {
        await manager.query(
            `UPDATE task_assignments
             SET status = 'failed', last_error = ?, finished_at = ?
             WHERE id = ?`,
            [reason, now.toISOString(), assignment.id],
        )

        if (exhausted) {
            await manager.query(
                `UPDATE tasks SET status = 'awaiting_human', updated_at = ?, version = version + 1
                 WHERE id = ? AND deleted_at IS NULL`,
                [now.toISOString(), taskId],
            )
            return assignment.id
        }

        const nextId = uuidv7()
        await manager.query(
            `INSERT INTO task_assignments (id, task_id, agent_id, attempt, snapshot, status, rejection_reason, last_error, next_retry_at, assigned_at, finished_at)
             VALUES (?, ?, ?, ?, ?, 'active', NULL, NULL, ?, ?, NULL)`,
            [
                nextId,
                taskId,
                assignment.agent_id,
                Number(assignment.attempt) + 1,
                assignment.snapshot,
                computeRetryAt(Number(assignment.attempt), now),
                now.toISOString(),
            ],
        )
        return nextId
    })
    await logTaskUpdate(dataSource, agent.ownerId, taskId)

    const refreshed = await selectAssignmentById(dataSource, assignmentId)
    const refreshedTask = await getTask(dataSource, agent.ownerId, taskId)
    return { assignment: mapAssignment(refreshed), task: refreshedTask, exhausted }
}
