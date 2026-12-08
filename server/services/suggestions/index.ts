import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone.js'
import utc from 'dayjs/plugin/utc.js'
import type { DataSource } from 'typeorm'
import { addDaysKey } from '../../../shared/utils/dates'
import { visibleListParams, visibleListSql } from '../lists/access'
import type {
    MyDaySuggestionDto,
    MyDaySuggestionReason,
    MyDaySuggestionResponse,
} from '../../../shared/types/suggestions'

dayjs.extend(utc)
dayjs.extend(timezone)

interface SuggestionRow {
    id: string
    title: string
    due_at: string | null
    due_tz: string | null
    importance: number
    my_day_on: string | null
    list_name: string
}

function dueKey(dueAt: string | null, timeZone: string): string {
    return dueAt ? dayjs(dueAt).tz(timeZone).format('YYYY-MM-DD') : ''
}

const REASON_ORDER: Record<MyDaySuggestionReason, number> = {
    overdue: 0,
    'due-today': 1,
    important: 2,
    yesterday: 3,
}

/**
 * 我的一天的规则建议：逾期 / 今天到期 / 重要 / 昨日未完成。
 *
 * 每条任务只归入一个原因，按优先级去重；已在今天我的一天的任务不重复建议。
 */
export async function listMyDaySuggestions(
    dataSource: DataSource,
    ownerId: string,
    today: string,
    timeZone: string,
): Promise<MyDaySuggestionResponse> {
    const rows: SuggestionRow[] = await dataSource.query(
        `SELECT t.id, t.title, t.due_at, t.due_tz, t.importance, t.my_day_on, l.name AS list_name
         FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE ${visibleListSql('l')} AND t.deleted_at IS NULL AND l.deleted_at IS NULL
           AND t.status NOT IN ('done', 'cancelled')
           AND (t.my_day_on IS NULL OR t.my_day_on != ?)
         ORDER BY t.due_at IS NULL, t.due_at ASC, t.sort_order ASC`,
        [...visibleListParams(ownerId), today],
    )
    const yesterday = addDaysKey(today, -1)
    const suggestions: MyDaySuggestionDto[] = []
    for (const row of rows) {
        const key = dueKey(row.due_at, row.due_tz ?? timeZone)
        let reason: MyDaySuggestionReason | null = null
        if (key && key < today) {
            reason = 'overdue'
        } else if (key === today) {
            reason = 'due-today'
        } else if (row.importance > 0) {
            reason = 'important'
        } else if (row.my_day_on === yesterday) {
            reason = 'yesterday'
        }
        if (!reason) {
            continue
        }
        suggestions.push({
            taskId: row.id,
            title: row.title,
            listName: row.list_name,
            dueAt: row.due_at,
            importance: row.importance,
            reason,
        })
    }
    suggestions.sort((left, right) => {
        const order = REASON_ORDER[left.reason] - REASON_ORDER[right.reason]
        if (order !== 0) {
            return order
        }
        return (left.dueAt ?? '').localeCompare(right.dueAt ?? '') || left.title.localeCompare(right.title)
    })
    return { today, tz: timeZone, suggestions: suggestions.slice(0, 12) }
}
