import { getDataSource } from '../../database'
import { isShareNotifyEnabled } from '../../services/share-notifications'
import { requireUser } from '../../utils/session'

/**
 * 共享变更通知偏好；默认开启。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const dataSource = await getDataSource()
    return { enabled: await isShareNotifyEnabled(dataSource, user.id) }
})
