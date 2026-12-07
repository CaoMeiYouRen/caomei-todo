import { createArtifactSchema } from '../../../../../shared/validation/ai'
import { getDataSource } from '../../../../database'
import { createArtifact } from '../../../../services/ai/artifacts'
import { requireAgentScope } from '../../../../utils/agent-auth'
import { readValidatedJson } from '../../../../utils/validate'

/**
 * agent 追加 URL / 文件 / 摘要 / diff 产出物。
 */
export default defineEventHandler(async (event) => {
    const agent = await requireAgentScope(event, 'tasks:write')
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const input = await readValidatedJson(event, createArtifactSchema)
    const dataSource = await getDataSource()
    return createArtifact(dataSource, agent, taskId, input)
})
