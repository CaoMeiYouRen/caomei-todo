import { getDataSource } from '../../database'
import { updateTask } from '../../services/tasks'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { updateTaskSchema } from '../../../shared/validation/tasks'

/**
 * 更新任务字段或完成状态。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const input = await readValidatedJson(event, updateTaskSchema)
    const dataSource = await getDataSource()
    return updateTask(dataSource, user.id, id, input)
})
