import { getDataSource } from '../../database'
import { deleteAgent } from '../../services/agents'
import { requireUser } from '../../utils/session'

/**
 * 软删除 agent；记录保留用于审计，token 立即失效。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少 agent ID' })
    }
    const dataSource = await getDataSource()
    await deleteAgent(dataSource, user.id, id)
    return { ok: true }
})
