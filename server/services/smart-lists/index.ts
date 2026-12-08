import { createError } from 'h3'
import type { DataSource } from 'typeorm'
import type { SmartListCounts, SmartListKey, SmartTaskDto } from '../../../shared/types/smart-lists'
import { listStepsForTasks, mapTask, type TaskRow } from '../tasks'
import { listTagsForTasks } from '../tags'
import { visibleListParams, visibleListSql } from '../lists/access'

interface SmartTaskRow extends TaskRow {
    list_name: string
    list_icon: string | null
    list_color: string | null
}

interface CountRow {
    my_day: number
    important: number
    planned: number
    assigned: number
    all_tasks: number
    completed: number
}

const SMART_KEYS: SmartListKey[] = ['my-day', 'important', 'planned', 'assigned', 'all', 'completed']

export function isSmartListKey(value: string): value is SmartListKey {
    return SMART_KEYS.includes(value as SmartListKey)
}

function badRequest(message: string): never {
    throw createError({ statusCode: 400, statusMessage: message })
}

/**
 * 智能清单计数；today 由客户端提供，避免服务端时区与用户日历不一致。
 */
export async function getSmartListCounts(
    dataSource: DataSource,
    ownerId: string,
    today: string,
): Promise<SmartListCounts> {
    const rows: CountRow[] = await dataSource.query(
        `SELECT
            COALESCE(SUM(CASE WHEN t.my_day_on = ? AND t.status NOT IN ('done', 'cancelled') THEN 1 ELSE 0 END), 0) AS my_day,
            COALESCE(SUM(CASE WHEN t.importance > 0 AND t.status NOT IN ('done', 'cancelled') THEN 1 ELSE 0 END), 0) AS important,
            COALESCE(SUM(CASE WHEN t.due_at IS NOT NULL AND t.status NOT IN ('done', 'cancelled') THEN 1 ELSE 0 END), 0) AS planned,
            COALESCE(SUM(CASE WHEN t.assignee_type = 'user' AND t.assignee_id = ? AND t.status NOT IN ('done', 'cancelled') THEN 1 ELSE 0 END), 0) AS assigned,
            COALESCE(SUM(CASE WHEN t.status NOT IN ('done', 'cancelled') THEN 1 ELSE 0 END), 0) AS all_tasks,
            COALESCE(SUM(CASE WHEN t.status IN ('done', 'cancelled') THEN 1 ELSE 0 END), 0) AS completed
         FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE ${visibleListSql('l')} AND t.deleted_at IS NULL AND l.deleted_at IS NULL`,
        [today, ownerId, ...visibleListParams(ownerId)],
    )
    const row = rows[0]
    return {
        myDay: Number(row?.my_day ?? 0),
        important: Number(row?.important ?? 0),
        planned: Number(row?.planned ?? 0),
        assigned: Number(row?.assigned ?? 0),
        all: Number(row?.all_tasks ?? 0),
        completed: Number(row?.completed ?? 0),
    }
}

function whereFor(key: SmartListKey): string {
    switch (key) {
        case 'my-day':
            return 'AND t.my_day_on = ?'
        case 'important':
            return 'AND t.importance > 0'
        case 'planned':
            return 'AND t.due_at IS NOT NULL'
        case 'assigned':
            return `AND t.assignee_type = 'user' AND t.assignee_id = ?`
        case 'completed':
            return `AND t.status IN ('done', 'cancelled')`
        case 'all':
            return ''
        default:
            return badRequest('未知的智能清单')
    }
}

function orderFor(key: SmartListKey): string {
    switch (key) {
        case 'planned':
            return 't.due_at ASC, t.sort_order ASC'
        case 'completed':
            return 't.completed_at DESC, t.updated_at DESC'
        case 'assigned':
            return 't.due_at IS NULL, t.due_at ASC, t.importance DESC, t.sort_order ASC, t.created_at ASC'
        case 'all':
            return 'l.sort_order ASC, t.sort_order ASC, t.created_at ASC'
        default:
            return 't.sort_order ASC, t.created_at ASC'
    }
}

/**
 * 智能清单任务；跨列表查询，返回列表名与图标供任务行展示。
 */
export async function listSmartTasks(
    dataSource: DataSource,
    ownerId: string,
    key: SmartListKey,
    today: string,
): Promise<SmartTaskDto[]> {
    const where = whereFor(key)
    const params: unknown[] = [...visibleListParams(ownerId)]
    if (key === 'my-day') {
        params.push(today)
    }
    if (key === 'assigned') {
        params.push(ownerId)
    }
    const rows: SmartTaskRow[] = await dataSource.query(
        `SELECT t.*, l.name AS list_name, l.icon AS list_icon, l.color AS list_color
         FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE ${visibleListSql('l')} AND t.deleted_at IS NULL AND l.deleted_at IS NULL ${where}
         ORDER BY ${orderFor(key)}`,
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
        listIcon: row.list_icon,
        listColor: row.list_color,
    }))
}
