import { getDataSource } from '../../../database'
import { listsOverviewForAgent } from '../../../services/ai/agent-tools'
import { requireAgentScope } from '../../../utils/agent-auth'

/**
 * MCP lists_overview：列表与计数总览。
 */
export default defineEventHandler(async (event) => {
    const agent = await requireAgentScope(event, 'lists:read')
    const dataSource = await getDataSource()
    return listsOverviewForAgent(dataSource, agent)
})
