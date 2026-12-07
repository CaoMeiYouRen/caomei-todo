import { agentCreateTaskSchema } from '../../../../shared/validation/ai'
import { getDataSource } from '../../../database'
import { createTaskForAgent } from '../../../services/ai/agent-tools'
import { requireAgentScope } from '../../../utils/agent-auth'
import { readValidatedJson } from '../../../utils/validate'

/**
 * MCP tasks_create：clientRequestId 幂等创建任务。
 */
export default defineEventHandler(async (event) => {
    const agent = await requireAgentScope(event, 'tasks:write')
    const input = await readValidatedJson(event, agentCreateTaskSchema)
    const dataSource = await getDataSource()
    return createTaskForAgent(dataSource, agent, input)
})
