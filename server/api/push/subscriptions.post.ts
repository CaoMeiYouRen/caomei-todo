import { getDataSource } from '../../database'
import { savePushSubscription } from '../../services/push/subscriptions'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { pushSubscriptionSchema } from '../../../shared/validation/push'

/**
 * 注册或刷新当前设备的 Web Push 订阅。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const input = await readValidatedJson(event, pushSubscriptionSchema)
    const dataSource = await getDataSource()
    setResponseStatus(event, 201)
    return savePushSubscription(dataSource, user.id, {
        ...input,
        userAgent: input.userAgent ?? getHeader(event, 'user-agent'),
    })
})
