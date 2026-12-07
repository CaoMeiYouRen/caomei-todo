import { getDataSource } from '../../../database'
import { rotateAgentToken } from '../../../services/agents'
import { requireUser } from '../../../utils/session'

/**
 * 轮换 token；旧 token 立即失效，新明文只返回一次。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少 agent ID' })
    }
    const dataSource = await getDataSource()
    return rotateAgentToken(dataSource, user.id, id)
})
