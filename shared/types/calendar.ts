import type { TaskStatus } from './tasks'

export type CalendarEventKind = 'due' | 'scheduled' | 'marker'

export interface CalendarEventDto {
    /** `${taskId}:${kind}:${start}`，供前端稳定复用 */
    id: string
    taskId: string
    listId: string
    listName: string
    title: string
    status: TaskStatus
    kind: CalendarEventKind
    allDay: boolean
    /** 事件在任务时区（due）或查询时区（scheduled）下的日期键 */
    dateKey: string
    start: string
    end: string | null
    overdue: boolean
    recurring: boolean
    assigneeType: 'human' | 'agent'
}

export interface CalendarResponse {
    from: string
    to: string
    tz: string
    events: CalendarEventDto[]
}
