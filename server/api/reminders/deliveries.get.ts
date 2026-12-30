import { createError } from 'h3'
import { getDataSource } from '../../database'
import { listReminderDeliveriesPage } from '../../services/reminders/test'
import { reminderDeliveriesQuerySchema } from '../../../shared/validation/reminders'
import { requireUser } from '../../utils/session'

/**
 * 最近提醒投递记录：真实任务的 fire 与测试提醒日志合并后分页返回。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const parsed = reminderDeliveriesQuerySchema.safeParse(getQuery(event))
    if (!parsed.success) {
        throw createError({ statusCode: 400, message: '投递记录分页参数无效' })
    }
    const dataSource = await getDataSource()
    return listReminderDeliveriesPage(dataSource, user.id, parsed.data)
})
