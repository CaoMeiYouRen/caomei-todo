import { getDataSource } from '../../database'
import { getSmartListCounts } from '../../services/smart-lists'
import { readTodayQuery } from '../../utils/date-query'
import { requireUser } from '../../utils/session'

/**
 * 侧栏智能清单计数。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const today = readTodayQuery(event)
    const dataSource = await getDataSource()
    return getSmartListCounts(dataSource, user.id, today)
})
