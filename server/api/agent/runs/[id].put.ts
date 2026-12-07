import { updateRunSchema } from '../../../../shared/validation/ai'
import { getDataSource } from '../../../database'
import { updateRun } from '../../../services/ai/runs'
import { requireAgentScope } from '../../../utils/agent-auth'
import { readValidatedJson } from '../../../utils/validate'

/**
 * agent 上报运行结果与 token 用量。
 */
export default defineEventHandler(async (event) => {
    const agent = await requireAgentScope(event, 'tasks:write')
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少运行记录 ID' })
    }
    const input = await readValidatedJson(event, updateRunSchema)
    const dataSource = await getDataSource()
    return updateRun(dataSource, agent, id, input)
})
