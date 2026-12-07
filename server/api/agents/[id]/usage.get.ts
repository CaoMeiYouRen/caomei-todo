import { agentUsageQuerySchema } from '../../../../shared/validation/ai'
import { getDataSource } from '../../../database'
import { getAgentUsage } from '../../../services/ai/cost'
import { requireUser } from '../../../utils/session'
import { readValidatedQuery } from '../../../utils/validate'

/**
 * agent 月度用量与预算状态。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少 agent ID' })
    }
    const query = readValidatedQuery(event, agentUsageQuerySchema)
    const dataSource = await getDataSource()
    return getAgentUsage(dataSource, user.id, id, query.month)
})
