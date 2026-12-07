import { updateAgentSchema } from '../../../shared/validation/agents'
import { getDataSource } from '../../database'
import { updateAgent } from '../../services/agents'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'

/**
 * 更新 agent 名称、scope、预算或启停状态。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少 agent ID' })
    }
    const input = await readValidatedJson(event, updateAgentSchema)
    const dataSource = await getDataSource()
    return updateAgent(dataSource, user.id, id, input)
})
