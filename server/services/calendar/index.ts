import dayjs from 'dayjs'
import timezone from 'dayjs/plugin/timezone.js'
import utc from 'dayjs/plugin/utc.js'
import type { DataSource } from 'typeorm'
import { visibleListParams, visibleListSql } from '../lists/access'
import { occurrencesBetween } from '../../../shared/recurrence'
import type { CalendarEventDto, CalendarResponse } from '../../../shared/types/calendar'
import type { CalendarQuery } from '../../../shared/validation/calendar'

dayjs.extend(utc)
dayjs.extend(timezone)

interface CalendarRow {
    id: string
    list_id: string
    title: string
    status: CalendarEventDto['status']
    importance: number
    due_at: string | null
    due_tz: string | null
    scheduled_start: string | null
    scheduled_end: string | null
    rrule: string | null
    rrule_dtstart: string | null
    tz: string | null
    assignee_type: string | null
    list_name: string
}

function isAllDayDue(dueAt: string, dueTz: string | null): boolean {
    if (!dueTz) {
        return false
    }
    const local = dayjs(dueAt).tz(dueTz)
    return local.hour() === 0 && local.minute() === 0 && local.second() === 0
}

function localDateKey(value: string, timeZone: string): string {
    return dayjs(value).tz(timeZone).format('YYYY-MM-DD')
}

function overlaps(start: string, end: string | null, from: string, to: string): boolean {
    const blockEnd = end ?? start
    return Date.parse(start) < Date.parse(to) && Date.parse(blockEnd) > Date.parse(from)
}

function isRelevant(row: CalendarRow, from: string, to: string): boolean {
    if (row.rrule) {
        return Boolean(row.rrule_dtstart ?? row.due_at)
    }
    if (row.due_at && Date.parse(row.due_at) >= Date.parse(from) && Date.parse(row.due_at) <= Date.parse(to)) {
        return true
    }
    if (row.scheduled_start && overlaps(row.scheduled_start, row.scheduled_end, from, to)) {
        return true
    }
    return false
}

/**
 * 日历 L1 聚合：due 全天 / 时间点、scheduled 时间块、重复 occurrence。
 *
 * 区间语义：due 与 occurrence 含端点 [from, to]；scheduled 时间块与 [from, to) 相交即纳入。
 * AI 任务（assignee_type = agent）只返回 marker，不返回时间块。
 */
export async function listCalendarEvents(
    dataSource: DataSource,
    ownerId: string,
    query: CalendarQuery,
): Promise<CalendarResponse> {
    const rows: CalendarRow[] = await dataSource.query(
        `SELECT t.id, t.list_id, t.title, t.status, t.importance, t.due_at, t.due_tz,
                t.scheduled_start, t.scheduled_end, t.rrule, t.rrule_dtstart, t.tz,
                t.assignee_type, l.name AS list_name
         FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE ${visibleListSql('l')} AND t.deleted_at IS NULL AND l.deleted_at IS NULL
           AND t.status != 'cancelled'`,
        [...visibleListParams(ownerId)],
    )
    const now = Date.now()
    const events: CalendarEventDto[] = []

    for (const row of rows) {
        if (!isRelevant(row, query.from, query.to)) {
            continue
        }
        const assigneeType = row.assignee_type === 'agent' ? 'agent' : 'human'
        const allDay = Boolean(row.due_at && isAllDayDue(row.due_at, row.due_tz))
        const overdue = (start: string): boolean => Date.parse(start) < now && row.status !== 'done'

        if (row.rrule) {
            const dtstart = row.rrule_dtstart ?? row.due_at
            if (!dtstart) {
                continue
            }
            let occurrences: string[] = []
            try {
                occurrences = occurrencesBetween(
                    row.rrule,
                    dtstart,
                    row.tz ?? 'UTC',
                    query.from,
                    query.to,
                )
            } catch {
                occurrences = []
            }
            for (const occurrence of occurrences) {
                events.push({
                    id: `${row.id}:due:${occurrence}`,
                    taskId: row.id,
                    listId: row.list_id,
                    listName: row.list_name,
                    title: row.title,
                    status: row.status,
                    kind: assigneeType === 'agent' ? 'marker' : 'due',
                    allDay,
                    dateKey: localDateKey(occurrence, row.due_tz ?? query.tz ?? 'UTC'),
                    start: occurrence,
                    end: null,
                    overdue: overdue(occurrence),
                    recurring: true,
                    assigneeType,
                })
            }
            continue
        }

        if (row.due_at
            && Date.parse(row.due_at) >= Date.parse(query.from)
            && Date.parse(row.due_at) <= Date.parse(query.to)) {
            events.push({
                id: `${row.id}:${assigneeType === 'agent' ? 'marker' : 'due'}:${row.due_at}`,
                taskId: row.id,
                listId: row.list_id,
                listName: row.list_name,
                title: row.title,
                status: row.status,
                kind: assigneeType === 'agent' ? 'marker' : 'due',
                allDay,
                dateKey: localDateKey(row.due_at, row.due_tz ?? query.tz ?? 'UTC'),
                start: row.due_at,
                end: null,
                overdue: overdue(row.due_at),
                recurring: false,
                assigneeType,
            })
        }

        if (row.scheduled_start && assigneeType !== 'agent'
            && overlaps(row.scheduled_start, row.scheduled_end, query.from, query.to)) {
            events.push({
                id: `${row.id}:scheduled:${row.scheduled_start}`,
                taskId: row.id,
                listId: row.list_id,
                listName: row.list_name,
                title: row.title,
                status: row.status,
                kind: 'scheduled',
                allDay: false,
                dateKey: localDateKey(row.scheduled_start, query.tz ?? 'UTC'),
                start: row.scheduled_start,
                end: row.scheduled_end ?? row.scheduled_start,
                overdue: overdue(row.scheduled_start),
                recurring: false,
                assigneeType,
            })
        }
    }

    events.sort((left, right) => Date.parse(left.start) - Date.parse(right.start) || left.id.localeCompare(right.id))
    return {
        from: query.from,
        to: query.to,
        tz: query.tz ?? 'UTC',
        events,
    }
}
