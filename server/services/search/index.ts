import type { DataSource } from 'typeorm'
import type { SearchResponse } from '../../../shared/types/search'
import type { TodoListSummary } from '../../../shared/types/lists'
import type { SmartTaskDto } from '../../../shared/types/smart-lists'
import { listStepsForTasks, mapTask, type TaskRow } from '../tasks'
import { listTagsForTasks } from '../tags'
import { visibleListParams, visibleListSql } from '../lists/access'
import { effectiveListRole } from '../lists/permissions'

interface SmartTaskRow extends TaskRow {
    list_name: string
    list_icon: string | null
    list_color: string | null
}

interface ListRow {
    id: string
    owner_id: string
    member_role: string | null
    member_count: number
    name: string
    color: string | null
    icon: string | null
    group_id: string | null
    sort_order: number
    sort_mode: string
    background_key: string | null
    version: number
    total_tasks: number
    incomplete_tasks: number
}

function escapeLike(value: string): string {
    return value.replace(/[\\%_]/g, (match) => `\\${match}`)
}

/**
 * 搜索任务与列表；默认排除已完成，空查询直接返回空结果。
 */
export async function search(
    dataSource: DataSource,
    ownerId: string,
    query: string,
    includeCompleted: boolean,
): Promise<SearchResponse> {
    const keyword = query.trim()
    if (!keyword) {
        return { tasks: [], lists: [] }
    }
    const pattern = `%${escapeLike(keyword)}%`
    const completedCondition = includeCompleted
        ? ''
        : `AND t.status NOT IN ('done', 'cancelled')`

    const taskRows: SmartTaskRow[] = await dataSource.query(
        `SELECT DISTINCT t.*, l.name AS list_name, l.icon AS list_icon, l.color AS list_color
         FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE ${visibleListSql('l')} AND t.deleted_at IS NULL AND l.deleted_at IS NULL ${completedCondition}
           AND (
             t.title LIKE ? ESCAPE '\\'
             OR COALESCE(t.notes, '') LIKE ? ESCAPE '\\'
             OR l.name LIKE ? ESCAPE '\\'
             OR EXISTS (
                 SELECT 1 FROM task_steps s
                 WHERE s.task_id = t.id AND s.deleted_at IS NULL AND s.title LIKE ? ESCAPE '\\'
             )
             OR EXISTS (
                 SELECT 1 FROM task_tags tt
                 JOIN tags g ON g.id = tt.tag_id
                 WHERE tt.task_id = t.id AND g.owner_id = ? AND g.name LIKE ? ESCAPE '\\'
             )
           )
         ORDER BY t.updated_at DESC
         LIMIT 100`,
        [
            ...visibleListParams(ownerId),
            pattern,
            pattern,
            pattern,
            pattern,
            ownerId,
            pattern,
        ],
    )
    const taskIds = taskRows.map((row) => row.id)
    const [steps, tags] = await Promise.all([
        listStepsForTasks(dataSource, taskIds),
        listTagsForTasks(dataSource, taskIds),
    ])
    const tasks: SmartTaskDto[] = taskRows.map((row) => ({
        ...mapTask(row, steps.get(row.id) ?? [], tags.get(row.id) ?? []),
        listName: row.list_name,
        listIcon: row.list_icon,
        listColor: row.list_color,
    }))

    const listRows: ListRow[] = await dataSource.query(
        `SELECT l.id, l.owner_id, m.role AS member_role, l.name, l.color, l.icon, l.group_id, l.sort_order, l.sort_mode, l.background_key, l.version,
                (SELECT COUNT(*) FROM list_members lm
                  WHERE lm.list_id = l.id AND lm.principal_type = 'user' AND lm.deleted_at IS NULL) AS member_count,
                (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.deleted_at IS NULL) AS total_tasks,
                (SELECT COUNT(*) FROM tasks t
                  WHERE t.list_id = l.id AND t.deleted_at IS NULL AND t.status NOT IN ('done', 'cancelled')) AS incomplete_tasks
         FROM lists l
         LEFT JOIN list_members m
             ON m.list_id = l.id AND m.principal_type = 'user' AND m.principal_id = ? AND m.deleted_at IS NULL
         WHERE ${visibleListSql('l')} AND l.deleted_at IS NULL AND l.name LIKE ? ESCAPE '\\'
         ORDER BY l.sort_order ASC, l.created_at ASC`,
        [ownerId, ...visibleListParams(ownerId), pattern],
    )

    return {
        tasks,
        lists: listRows.map((row) => ({
            id: row.id,
            name: row.name,
            role: effectiveListRole(row.owner_id, row.member_role, ownerId) ?? 'viewer',
            memberCount: Number(row.member_count ?? 0),
            color: row.color,
            icon: row.icon,
            groupId: row.group_id ?? null,
            sortOrder: Number(row.sort_order),
            sortMode: (row.sort_mode as TodoListSummary['sortMode']) ?? 'manual',
            backgroundKey: row.background_key ?? null,
            version: Number(row.version),
            totalTasks: Number(row.total_tasks),
            incompleteTasks: Number(row.incomplete_tasks),
        })),
    }
}
