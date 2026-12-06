import { getDataSource } from '../../database'
import { buildSnapshot } from '../../services/sync'
import { requireUser } from '../../utils/session'

/**
 * 全量快照；cursor 过期或首次离线镜像时使用。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const dataSource = await getDataSource()
    return buildSnapshot(dataSource, user.id)
})
