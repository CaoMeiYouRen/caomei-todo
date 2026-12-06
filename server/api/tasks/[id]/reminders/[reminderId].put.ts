import { getDataSource } from '../../../../database'
import { updateReminder } from '../../../../services/reminders'
import { requireUser } from '../../../../utils/session'
import { readValidatedJson } from '../../../../utils/validate'
import { updateReminderSchema } from '../../../../../shared/validation/reminders'

/**
 * 更新提醒规则。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    const reminderId = getRouterParam(event, 'reminderId')
    if (!taskId || !reminderId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务或提醒 ID' })
    }
    const input = await readValidatedJson(event, updateReminderSchema)
    const dataSource = await getDataSource()
    return updateReminder(dataSource, user.id, taskId, reminderId, input)
})
