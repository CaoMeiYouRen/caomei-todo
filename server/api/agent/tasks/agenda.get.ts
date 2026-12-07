import { agentAgendaQuerySchema } from '../../../../shared/validation/ai'
import { getDataSource } from '../../../database'
import { getAgendaForAgent } from '../../../services/ai/agent-tools'
import { withAgentAudit } from '../../../services/ai/audit'
import { requireAgentScope } from '../../../utils/agent-auth'
import { readValidatedQuery } from '../../../utils/validate'

/**
 * MCP tasks_agenda：今日与逾期概览。
 */
export default defineEventHandler(async (event) => {
    const agent = await requireAgentScope(event, 'tasks:read')
    const query = readValidatedQuery(event, agentAgendaQuerySchema)
    const dataSource = await getDataSource()
    return withAgentAudit(dataSource, agent, 'tasks_agenda', {
        today: query.today ?? null,
    }, () => getAgendaForAgent(dataSource, agent, query.today))
})
