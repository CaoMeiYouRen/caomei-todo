import { createAgentSchema } from '../../../shared/validation/agents'
import { getDataSource } from '../../database'
import { createAgent } from '../../services/agents'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'

/**
 * 创建 agent；明文 token 只在本次响应中返回。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const input = await readValidatedJson(event, createAgentSchema)
    const dataSource = await getDataSource()
    return createAgent(dataSource, user.id, input)
})
