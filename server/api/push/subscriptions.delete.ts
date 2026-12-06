import { getDataSource } from '../../database'
import { deletePushSubscription } from '../../services/push/subscriptions'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { deletePushSubscriptionSchema } from '../../../shared/validation/push'

/**
 * 删除当前设备的 Web Push 订阅；只允许删除自己的订阅。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const input = await readValidatedJson(event, deletePushSubscriptionSchema)
    const dataSource = await getDataSource()
    const deleted = await deletePushSubscription(dataSource, user.id, input.endpoint)
    return { ok: deleted }
})
