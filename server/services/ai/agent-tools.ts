import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import type { SmartTaskDto } from '../../../shared/types/smart-lists'
import type { TaskDto, TaskStatus } from '../../../shared/types/tasks'
import type { CreateArtifactInput } from '../../../shared/validation/ai'
import type { CreateTaskInput, UpdateTaskInput } from '../../../shared/validation/tasks'
import { addDaysKey, localDateKey, localDayStartIso } from '../../../shared/utils/dates'
import { listTagsForTasks } from '../tags'
import { createTask, getTask, listStepsForTasks, mapTask, updateTask, type TaskRow } from '../tasks'
import { listLists } from '../lists'
import { search } from '../search'
import { completeAssignment } from './state'
import { createArtifact } from './artifacts'
import { requireActiveAssignment, type AgentIdentity } from './access'
import { executeIdempotent, hashRequest } from './idempotency'

interface AgentTaskRow extends TaskRow {
    list_name: string
}

export interface AgentTaskQuery {
    status?: TaskStatus
    listId?: string
    dueBefore?: string
    limit?: number
}

export interface AgentSearchQuery {
    query: string
    limit?: number
}

export interface AgentCreateTaskInput {
    clientRequestId: string
    title: string
    listId?: string
    notes?: string | null
    importance?: number
    dueAt?: string | null
    dueTz?: string | null
    scheduledStart?: string | null
    scheduledEnd?: string | null
    myDayOn?: string | null
    rrule?: string | null
    rruleDtstart?: string | null
    tz?: string | null
}

export interface AgentUpdateTaskInput {
    title?: string
    notes?: string | null
    dueAt?: string | null
    importance?: number
    artifacts?: CreateArtifactInput[]
}

export interface AgentAgenda {
    date: string
    todayCount: number
    overdueCount: number
    overdue: Array<{ id: string, title: string, dueAt: string }>
    summary: string
}

function toLimit(value: number | undefined): number {
    return Math.min(Math.max(value ?? 50, 1), 100)
}

/**
 * agent 查询 owner 的任务；支持 status / listId / dueBefore / limit。
 */
export async function listTasksForAgent(
    dataSource: DataSource,
    agent: AgentIdentity,
    query: AgentTaskQuery,
): Promise<SmartTaskDto[]> {
    const conditions: string[] = ['l.owner_id = ?', 't.deleted_at IS NULL', 'l.deleted_at IS NULL']
    const params: unknown[] = [agent.ownerId]
    if (query.status) {
        conditions.push('t.status = ?')
        params.push(query.status)
    }
    if (query.listId) {
        conditions.push('t.list_id = ?')
        params.push(query.listId)
    }
    if (query.dueBefore) {
        conditions.push('t.due_at IS NOT NULL AND t.due_at <= ?')
        params.push(query.dueBefore)
    }
    params.push(toLimit(query.limit))

    const rows: AgentTaskRow[] = await dataSource.query(
        `SELECT t.*, l.name AS list_name
         FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY (t.due_at IS NULL) ASC, t.due_at ASC, t.updated_at DESC
         LIMIT ?`,
        params,
    )
    const taskIds = rows.map((row) => row.id)
    const [steps, tags] = await Promise.all([
        listStepsForTasks(dataSource, taskIds),
        listTagsForTasks(dataSource, taskIds),
    ])
    return rows.map((row) => ({
        ...mapTask(row, steps.get(row.id) ?? [], tags.get(row.id) ?? []),
        listName: row.list_name,
        listIcon: null,
        listColor: null,
    }))
}

export async function searchTasksForAgent(
    dataSource: DataSource,
    agent: AgentIdentity,
    query: AgentSearchQuery,
): Promise<SmartTaskDto[]> {
    const result = await search(dataSource, agent.ownerId, query.query, false)
    return result.tasks.slice(0, toLimit(query.limit))
}

/**
 * 创建任务；clientRequestId 幂等，重复调用返回同一条任务。
 */
export async function createTaskForAgent(
    dataSource: DataSource,
    agent: AgentIdentity,
    input: AgentCreateTaskInput,
): Promise<TaskDto> {
    const requestHash = hashRequest(input)
    return executeIdempotent(
        dataSource,
        {
            agentId: agent.id,
            tool: 'tasks_create',
            clientRequestId: input.clientRequestId,
            requestHash,
        },
        async () => {
            let listId = input.listId
            if (!listId) {
                const snapshot = await listLists(dataSource, agent.ownerId)
                listId = snapshot.lists[0]?.id
            }
            if (!listId) {
                throw createError({ statusCode: 409, statusMessage: '没有可用的列表' })
            }
            const payload: CreateTaskInput = {
                title: input.title,
                notes: input.notes,
                importance: input.importance,
                dueAt: input.dueAt,
                dueTz: input.dueTz,
                scheduledStart: input.scheduledStart,
                scheduledEnd: input.scheduledEnd,
                myDayOn: input.myDayOn,
                rrule: input.rrule,
                rruleDtstart: input.rruleDtstart,
                tz: input.tz,
            }
            return createTask(dataSource, agent.ownerId, listId, payload)
        },
    )
}

/**
 * 更新白名单字段并追加产出物；只允许当前指派给该 agent 的任务。
 */
export async function updateTaskForAgent(
    dataSource: DataSource,
    agent: AgentIdentity,
    taskId: string,
    input: AgentUpdateTaskInput,
): Promise<TaskDto> {
    await requireActiveAssignment(dataSource, agent, taskId)
    const patch: UpdateTaskInput = {}
    if (input.title !== undefined) {
        patch.title = input.title
    }
    if (input.notes !== undefined) {
        patch.notes = input.notes
    }
    if (input.dueAt !== undefined) {
        patch.dueAt = input.dueAt
    }
    if (input.importance !== undefined) {
        patch.importance = input.importance
    }

    const updated = Object.keys(patch).length > 0
        ? await updateTask(dataSource, agent.ownerId, taskId, patch)
        : await getTask(dataSource, agent.ownerId, taskId)

    for (const artifact of input.artifacts ?? []) {
        await createArtifact(dataSource, agent, taskId, artifact)
    }
    return updated
}

export async function completeTaskForAgent(
    dataSource: DataSource,
    agent: AgentIdentity,
    taskId: string,
): Promise<TaskDto> {
    await requireActiveAssignment(dataSource, agent, taskId)
    const result = await completeAssignment(dataSource, agent, taskId)
    return result.task
}

/**
 * 今日 / 逾期概览，返回可直接展示的结论式摘要。
 */
export async function getAgendaForAgent(dataSource: DataSource, agent: AgentIdentity, today?: string): Promise<AgentAgenda> {
    const date = today ?? localDateKey()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        throw createError({ statusCode: 400, statusMessage: 'today 需为 YYYY-MM-DD' })
    }
    const todayStart = localDayStartIso(date)
    const tomorrowStart = localDayStartIso(addDaysKey(date, 1))

    const rows: Array<{ id: string, title: string, due_at: string }> = await dataSource.query(
        `SELECT t.id, t.title, t.due_at
         FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE l.owner_id = ?
           AND t.deleted_at IS NULL
           AND l.deleted_at IS NULL
           AND t.status NOT IN ('done', 'cancelled')
           AND t.due_at IS NOT NULL
           AND t.due_at < ?
         ORDER BY t.due_at ASC`,
        [agent.ownerId, tomorrowStart],
    )

    const overdue = rows.filter((row) => row.due_at < todayStart)
    const todayTasks = rows.filter((row) => row.due_at >= todayStart)
    const summary = overdue.length > 0
        ? `今天 ${todayTasks.length} 条，逾期 ${overdue.length} 条；逾期：${overdue.slice(0, 3).map((row) => row.title).join('、')}`
        : `今天 ${todayTasks.length} 条，逾期 0 条`

    return {
        date,
        todayCount: todayTasks.length,
        overdueCount: overdue.length,
        overdue: overdue.map((row) => ({ id: row.id, title: row.title, dueAt: row.due_at })),
        summary,
    }
}

/**
 * 列表与计数总览。
 */
export async function listsOverviewForAgent(dataSource: DataSource, agent: AgentIdentity): Promise<unknown> {
    const snapshot = await listLists(dataSource, agent.ownerId)
    return {
        totalLists: snapshot.lists.length,
        lists: snapshot.lists.map((list) => ({
            id: list.id,
            name: list.name,
            icon: list.icon,
            totalTasks: list.totalTasks,
            incompleteTasks: list.incompleteTasks,
        })),
    }
}
