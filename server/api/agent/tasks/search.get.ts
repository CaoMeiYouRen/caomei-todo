import { agentSearchQuerySchema } from '../../../../shared/validation/ai'
import { getDataSource } from '../../../database'
import { searchTasksForAgent } from '../../../services/ai/agent-tools'
import { withAgentAudit } from '../../../services/ai/audit'
import { requireAgentScope } from '../../../utils/agent-auth'
import { readValidatedQuery } from '../../../utils/validate'

/**
 * MCP tasks_search：按标题、备注或标签搜索任务。
 */
export default defineEventHandler(async (event) => {
    const agent = await requireAgentScope(event, 'tasks:read')
    const query = readValidatedQuery(event, agentSearchQuerySchema)
    const dataSource = await getDataSource()
    return withAgentAudit(dataSource, agent, 'tasks_search', {
        queryLength: query.query.length,
        limit: query.limit ?? null,
    }, () => searchTasksForAgent(dataSource, agent, query))
})
