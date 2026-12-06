import { getDataSource } from '../../database'
import { isSmartListKey, listSmartTasks } from '../../services/smart-lists'
import { readTodayQuery } from '../../utils/date-query'
import { requireUser } from '../../utils/session'

/**
 * 智能清单任务；key 取 my-day / important / planned / all / completed。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const key = getRouterParam(event, 'key')
    if (!key || !isSmartListKey(key)) {
        throw createError({ statusCode: 400, statusMessage: '未知的智能清单' })
    }
    const today = readTodayQuery(event)
    const dataSource = await getDataSource()
    return listSmartTasks(dataSource, user.id, key, today)
})
