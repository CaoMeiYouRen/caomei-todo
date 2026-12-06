import { getDataSource } from '../../database'
import { listReminderDeliveries } from '../../services/reminders/test'
import { requireUser } from '../../utils/session'

/**
 * 最近提醒投递记录：真实任务的 fire 与测试提醒日志合并。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const dataSource = await getDataSource()
    return listReminderDeliveries(dataSource, user.id, 20)
})
