import { getDataSource } from '../../../database'
import { listReminders } from '../../../services/reminders'
import { requireUser } from '../../../utils/session'

/**
 * 任务下的提醒列表。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const dataSource = await getDataSource()
    return listReminders(dataSource, user.id, taskId)
})
