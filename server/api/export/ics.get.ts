import { getDataSource } from '../../database'
import { buildIcs, type IcsReminder } from '../../services/export/ics'
import { buildJsonExport } from '../../services/export/json'
import { requireUser } from '../../utils/session'
import { visibleListParams, visibleListSql } from '../../services/lists/access'

interface ReminderRow {
    task_id: string
    anchor: IcsReminder['anchor']
    offset_seconds: number | null
    absolute_at: string | null
}

/**
 * ICS VTODO 导出；可作为 Thunderbird 等客户端的只读副本。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const dataSource = await getDataSource()
    const pkg = await buildJsonExport(dataSource, user.id, { includeShared: true })
    const rows: ReminderRow[] = await dataSource.query(
        `SELECT r.task_id, r.anchor, r.offset_seconds, r.absolute_at
         FROM reminders r
         JOIN tasks t ON t.id = r.task_id
         JOIN lists l ON l.id = t.list_id
         WHERE ${visibleListSql('l')} AND r.enabled = 1 AND t.deleted_at IS NULL AND l.deleted_at IS NULL
         ORDER BY r.created_at ASC`,
        [...visibleListParams(user.id)],
    )
    const remindersByTask = new Map<string, IcsReminder[]>()
    for (const row of rows) {
        const list = remindersByTask.get(row.task_id) ?? []
        list.push({ anchor: row.anchor, offsetSeconds: row.offset_seconds, absoluteAt: row.absolute_at })
        remindersByTask.set(row.task_id, list)
    }
    setHeader(event, 'Content-Type', 'text/calendar; charset=utf-8')
    setHeader(event, 'Content-Disposition', 'attachment; filename="caomei-todo.ics"')
    return buildIcs(pkg, remindersByTask)
})
