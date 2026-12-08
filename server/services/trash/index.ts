import type { DataSource } from 'typeorm'
import type { TrashResponse } from '../../../shared/types/trash'
import { visibleListParams, visibleListSql } from '../lists/access'

export async function listTrash(
    dataSource: DataSource,
    ownerId: string,
    limit: number,
    offset: number,
): Promise<TrashResponse> {
    const taskRows: Array<{
        id: string
        title: string
        list_id: string
        list_name: string
        list_deleted_at: string | null
        deleted_at: string
    }> = await dataSource.query(
        `SELECT t.id, t.title, t.list_id, l.name AS list_name, l.deleted_at AS list_deleted_at, t.deleted_at
         FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE ${visibleListSql('l')} AND t.deleted_at IS NOT NULL
         ORDER BY t.deleted_at DESC
         LIMIT ? OFFSET ?`,
        [...visibleListParams(ownerId), limit, offset],
    )
    const listRows: Array<{
        id: string
        name: string
        icon: string | null
        deleted_at: string
        task_count: number
    }> = await dataSource.query(
        `SELECT l.id, l.name, l.icon, l.deleted_at,
            (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.deleted_at IS NULL) AS task_count
         FROM lists l
         WHERE l.owner_id = ? AND l.deleted_at IS NOT NULL
         ORDER BY l.deleted_at DESC
         LIMIT ? OFFSET ?`,
        [ownerId, limit, offset],
    )
    const taskTotal: Array<{ count: number }> = await dataSource.query(
        `SELECT COUNT(*) AS count FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE ${visibleListSql('l')} AND t.deleted_at IS NOT NULL`,
        [...visibleListParams(ownerId)],
    )
    const listTotal: Array<{ count: number }> = await dataSource.query(
        'SELECT COUNT(*) AS count FROM lists WHERE owner_id = ? AND deleted_at IS NOT NULL',
        [ownerId],
    )

    return {
        tasks: taskRows.map((row) => ({
            id: row.id,
            title: row.title,
            listId: row.list_id,
            listName: row.list_name,
            listDeleted: row.list_deleted_at !== null,
            deletedAt: row.deleted_at,
        })),
        lists: listRows.map((row) => ({
            id: row.id,
            name: row.name,
            icon: row.icon,
            taskCount: Number(row.task_count ?? 0),
            deletedAt: row.deleted_at,
        })),
        totalTasks: Number(taskTotal[0]?.count ?? 0),
        totalLists: Number(listTotal[0]?.count ?? 0),
        limit,
        offset,
    }
}

export async function clearTrash(
    dataSource: DataSource,
    ownerId: string,
): Promise<{ tasks: number, lists: number, tags: number }> {
    return dataSource.transaction(async (manager) => {
        const taskRows: Array<{ count: number }> = await manager.query(
            `SELECT COUNT(*) AS count FROM tasks t
             JOIN lists l ON l.id = t.list_id
             WHERE l.owner_id = ? AND (t.deleted_at IS NOT NULL OR l.deleted_at IS NOT NULL)`,
            [ownerId],
        )
        const listRows: Array<{ count: number }> = await manager.query(
            'SELECT COUNT(*) AS count FROM lists WHERE owner_id = ? AND deleted_at IS NOT NULL',
            [ownerId],
        )
        const tagRows: Array<{ count: number }> = await manager.query(
            'SELECT COUNT(*) AS count FROM tags WHERE owner_id = ? AND deleted_at IS NOT NULL',
            [ownerId],
        )

        await manager.query(
            `DELETE FROM tasks
             WHERE deleted_at IS NOT NULL
               AND list_id IN (SELECT id FROM lists WHERE owner_id = ?)`,
            [ownerId],
        )
        await manager.query(
            'DELETE FROM lists WHERE owner_id = ? AND deleted_at IS NOT NULL',
            [ownerId],
        )
        await manager.query(
            'DELETE FROM list_groups WHERE owner_id = ? AND deleted_at IS NOT NULL',
            [ownerId],
        )
        await manager.query(
            'DELETE FROM tags WHERE owner_id = ? AND deleted_at IS NOT NULL',
            [ownerId],
        )

        return {
            tasks: Number(taskRows[0]?.count ?? 0),
            lists: Number(listRows[0]?.count ?? 0),
            tags: Number(tagRows[0]?.count ?? 0),
        }
    })
}
