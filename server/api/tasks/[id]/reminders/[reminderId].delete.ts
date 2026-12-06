import { getDataSource } from '../../../../database'
import { deleteReminder } from '../../../../services/reminders'
import { requireUser } from '../../../../utils/session'

/**
 * 停用提醒规则（enabled = 0），保留投递历史。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    const reminderId = getRouterParam(event, 'reminderId')
    if (!taskId || !reminderId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务或提醒 ID' })
    }
    const dataSource = await getDataSource()
    await deleteReminder(dataSource, user.id, taskId, reminderId)
    return { ok: true }
})
