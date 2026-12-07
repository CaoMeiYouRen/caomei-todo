import { agentTaskQuerySchema } from '../../../../shared/validation/ai'
import { getDataSource } from '../../../database'
import { listTasksForAgent } from '../../../services/ai/agent-tools'
import { withAgentAudit } from '../../../services/ai/audit'
import { requireAgentScope } from '../../../utils/agent-auth'
import { readValidatedQuery } from '../../../utils/validate'

/**
 * MCP tasks_list：按状态、列表或到期时间查询任务。
 */
export default defineEventHandler(async (event) => {
    const agent = await requireAgentScope(event, 'tasks:read')
    const query = readValidatedQuery(event, agentTaskQuerySchema)
    const dataSource = await getDataSource()
    return withAgentAudit(dataSource, agent, 'tasks_list', {
        status: query.status ?? null,
        listId: query.listId ?? null,
        dueBefore: query.dueBefore ?? null,
        limit: query.limit ?? null,
    }, () => listTasksForAgent(dataSource, agent, query))
})
