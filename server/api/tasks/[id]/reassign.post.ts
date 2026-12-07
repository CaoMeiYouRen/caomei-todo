import { assignTaskSchema } from '../../../../shared/validation/ai'
import { getDataSource } from '../../../database'
import { reassignTask } from '../../../services/ai/assignment'
import { getTask } from '../../../services/tasks'
import { requireUser } from '../../../utils/session'
import { readValidatedJson } from '../../../utils/validate'

/**
 * 重新指派：生成新 attempt 并保留旧快照。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const input = await readValidatedJson(event, assignTaskSchema)
    const dataSource = await getDataSource()
    const assignment = await reassignTask(dataSource, user.id, taskId, input)
    const task = await getTask(dataSource, user.id, taskId)
    return { assignment, task }
})
