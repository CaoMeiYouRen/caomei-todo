import { getDataSource } from '../../database'
import { deleteChannel } from '../../services/channels'
import { requireUser } from '../../utils/session'

/**
 * 删除外部推送通道。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少通道 ID' })
    }
    const dataSource = await getDataSource()
    await deleteChannel(dataSource, user.id, id)
    return { ok: true }
})
