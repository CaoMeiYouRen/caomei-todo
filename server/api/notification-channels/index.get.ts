import { getDataSource } from '../../database'
import { listChannels } from '../../services/channels'
import { requireUser } from '../../utils/session'

/**
 * 当前用户的外部推送通道（不返回配置明文）。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const dataSource = await getDataSource()
    return listChannels(dataSource, user.id)
})
