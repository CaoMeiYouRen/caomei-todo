import { getDataSource } from '../../database'
import { sendTestReminder } from '../../services/reminders/test'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { sendTestReminderSchema } from '../../../shared/validation/reminders'

/**
 * 向当前用户的指定通道发送测试提醒，并写入投递记录。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const input = await readValidatedJson(event, sendTestReminderSchema)
    const dataSource = await getDataSource()
    return sendTestReminder(dataSource, user.id, input.channel)
})
