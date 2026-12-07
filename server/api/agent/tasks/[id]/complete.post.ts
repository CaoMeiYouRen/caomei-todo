import { getDataSource } from '../../../../database'
import { completeTaskForAgent } from '../../../../services/ai/agent-tools'
import { requireAgentScope } from '../../../../utils/agent-auth'

/**
 * agent 提交任务完成：进入 awaiting_human，不能直接 done。
 */
export default defineEventHandler(async (event) => {
    const agent = await requireAgentScope(event, 'tasks:write')
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const dataSource = await getDataSource()
    return completeTaskForAgent(dataSource, agent, taskId)
})
