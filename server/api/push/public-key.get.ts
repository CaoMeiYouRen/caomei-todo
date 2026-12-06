import { getVapidConfig } from '../../services/push/subscriptions'
import { requireUser } from '../../utils/session'

/**
 * 返回 Web Push 公钥；未配置 VAPID 时显式 503。
 */
export default defineEventHandler(async (event) => {
    await requireUser(event)
    const config = getVapidConfig()
    if (!config) {
        throw createError({ statusCode: 503, statusMessage: 'Web Push 未配置 VAPID 密钥' })
    }
    return { publicKey: config.publicKey }
})
