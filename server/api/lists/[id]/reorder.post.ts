import { getDataSource } from '../../../database'
import { reorderTasks } from '../../../services/tasks'
import { requireUser } from '../../../utils/session'
import { readValidatedJson } from '../../../utils/validate'
import { reorderTasksSchema } from '../../../../shared/validation/tasks'

/**
 * 手动排序任务；仅 manual 模式允许。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const listId = getRouterParam(event, 'id')
    if (!listId) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表 ID' })
    }
    const input = await readValidatedJson(event, reorderTasksSchema)
    const dataSource = await getDataSource()
    await reorderTasks(dataSource, user.id, listId, input.taskIds)
    return { ok: true }
})
