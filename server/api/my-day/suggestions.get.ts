import { createError } from 'h3'
import { getDataSource } from '../../database'
import { isValidTimeZone } from '../../../shared/recurrence'
import { listMyDaySuggestions } from '../../services/suggestions'
import { requireUser } from '../../utils/session'
import { readTodayQuery } from '../../utils/date-query'

/**
 * 我的一天的建议；today / tz 由客户端提供，避免服务端时区与用户日历不一致。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const today = readTodayQuery(event)
    const query = getQuery(event)
    const rawTz = typeof query.tz === 'string' ? query.tz : 'UTC'
    if (!isValidTimeZone(rawTz)) {
        throw createError({ statusCode: 400, statusMessage: '时区无效' })
    }
    const dataSource = await getDataSource()
    return listMyDaySuggestions(dataSource, user.id, today, rawTz)
})
