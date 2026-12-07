import { assignTaskSchema } from '../../../../shared/validation/ai'
import { getDataSource } from '../../../database'
import { assignTask } from '../../../services/ai/assignment'
import { getTask } from '../../../services/tasks'
import { requireUser } from '../../../utils/session'
import { readValidatedJson } from '../../../utils/validate'

/**
 * 指派任务给 agent，写入上下文快照并进入 blocked_on_agent。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const input = await readValidatedJson(event, assignTaskSchema)
    const dataSource = await getDataSource()
    const assignment = await assignTask(dataSource, user.id, taskId, input)
    const task = await getTask(dataSource, user.id, taskId)
    return { assignment, task }
})
