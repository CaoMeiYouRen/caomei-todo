import { failTaskSchema } from '../../../../../shared/validation/ai'
import { getDataSource } from '../../../../database'
import { failAssignment } from '../../../../services/ai/state'
import { requireAgentScope } from '../../../../utils/agent-auth'
import { readValidatedJson } from '../../../../utils/validate'

/**
 * agent 报告失败：未达上限按退避重试，达到上限转 awaiting_human。
 */
export default defineEventHandler(async (event) => {
    const agent = await requireAgentScope(event, 'tasks:write')
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const input = await readValidatedJson(event, failTaskSchema)
    const dataSource = await getDataSource()
    return failAssignment(dataSource, agent, taskId, input.error)
})
