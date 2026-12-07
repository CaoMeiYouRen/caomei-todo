import { agentUpdateTaskSchema } from '../../../../shared/validation/ai'
import { getDataSource } from '../../../database'
import { updateTaskForAgent } from '../../../services/ai/agent-tools'
import { requireAgentScope } from '../../../utils/agent-auth'
import { readValidatedJson } from '../../../utils/validate'

/**
 * MCP tasks_update：更新白名单字段并追加产出物。
 */
export default defineEventHandler(async (event) => {
    const agent = await requireAgentScope(event, 'tasks:write')
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const input = await readValidatedJson(event, agentUpdateTaskSchema)
    const dataSource = await getDataSource()
    return updateTaskForAgent(dataSource, agent, taskId, input)
})
