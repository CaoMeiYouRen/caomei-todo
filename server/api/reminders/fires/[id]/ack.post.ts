import { getDataSource } from '../../../../database'
import { ackReminderFire } from '../../../../services/reminders'
import { requireUser } from '../../../../utils/session'

/**
 * 通知点击或应用内确认后回写 ack。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const fireId = getRouterParam(event, 'id')
    if (!fireId) {
        throw createError({ statusCode: 400, statusMessage: '缺少投递 ID' })
    }
    const dataSource = await getDataSource()
    await ackReminderFire(dataSource, user.id, fireId)
    return { ok: true }
})
