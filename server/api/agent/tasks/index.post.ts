import { agentCreateTaskSchema } from '../../../../shared/validation/ai'
import { getDataSource } from '../../../database'
import { createTaskForAgent } from '../../../services/ai/agent-tools'
import { withAgentAudit } from '../../../services/ai/audit'
import { requireAgentScope } from '../../../utils/agent-auth'
import { readValidatedJson } from '../../../utils/validate'

/**
 * MCP tasks_create：clientRequestId 幂等创建任务。
 */
export default defineEventHandler(async (event) => {
    const agent = await requireAgentScope(event, 'tasks:write')
    const input = await readValidatedJson(event, agentCreateTaskSchema)
    const dataSource = await getDataSource()
    return withAgentAudit(dataSource, agent, 'tasks_create', {
        clientRequestId: input.clientRequestId,
        titleLength: input.title.length,
        listId: input.listId ?? null,
    }, () => createTaskForAgent(dataSource, agent, input))
})
