import { getDataSource } from '../database'
import { listCalendarEvents } from '../services/calendar'
import { calendarQuerySchema } from '../../shared/validation/calendar'
import { requireUser } from '../utils/session'
import { readValidatedQuery } from '../utils/validate'

/**
 * 日历 L1 聚合；只返回当前用户的任务，AI 任务只给标记不给时间块。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const query = readValidatedQuery(event, calendarQuerySchema)
    const dataSource = await getDataSource()
    return listCalendarEvents(dataSource, user.id, query)
})
