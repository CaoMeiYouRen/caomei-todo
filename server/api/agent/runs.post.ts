import { startRunSchema } from '../../../shared/validation/ai'
import { getDataSource } from '../../database'
import { startRun } from '../../services/ai/runs'
import { requireAgentScope } from '../../utils/agent-auth'
import { readValidatedJson } from '../../utils/validate'

/**
 * agent 开始一次运行；同一 task + attempt 幂等返回已有记录。
 */
export default defineEventHandler(async (event) => {
    const agent = await requireAgentScope(event, 'tasks:write')
    const input = await readValidatedJson(event, startRunSchema)
    const dataSource = await getDataSource()
    return startRun(dataSource, agent, input)
})
