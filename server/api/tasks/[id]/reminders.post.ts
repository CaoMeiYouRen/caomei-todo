import { getDataSource } from '../../../database'
import { createReminder } from '../../../services/reminders'
import { requireUser } from '../../../utils/session'
import { readValidatedJson } from '../../../utils/validate'
import { createReminderSchema } from '../../../../shared/validation/reminders'

/**
 * 在任务下新增提醒规则。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const input = await readValidatedJson(event, createReminderSchema)
    const dataSource = await getDataSource()
    setResponseStatus(event, 201)
    return createReminder(dataSource, user.id, taskId, input)
})
