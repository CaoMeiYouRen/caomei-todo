import { getDataSource } from '../../../database'
import { listTasks } from '../../../services/tasks'
import { requireUser } from '../../../utils/session'

/**
 * 列表内全部任务（含步骤）。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const listId = getRouterParam(event, 'id')
    if (!listId) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表 ID' })
    }
    const dataSource = await getDataSource()
    return listTasks(dataSource, user.id, listId)
})
