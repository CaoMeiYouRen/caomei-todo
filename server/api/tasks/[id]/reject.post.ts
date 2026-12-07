import { rejectTaskSchema } from '../../../../shared/validation/ai'
import { getDataSource } from '../../../database'
import { rejectTask } from '../../../services/ai/assignment'
import { getTask } from '../../../services/tasks'
import { requireUser } from '../../../utils/session'
import { readValidatedJson } from '../../../utils/validate'

/**
 * 驳回人工验收：记录原因，回到 blocked_on_agent 并生成新 attempt。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const input = await readValidatedJson(event, rejectTaskSchema)
    const dataSource = await getDataSource()
    const assignment = await rejectTask(dataSource, user.id, taskId, input)
    const task = await getTask(dataSource, user.id, taskId)
    return { assignment, task }
})
