import { getDataSource } from '../../database'
import { getTask } from '../../services/tasks'
import { requireUser } from '../../utils/session'

/**
 * 任务详情（含步骤）。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const dataSource = await getDataSource()
    return getTask(dataSource, user.id, id)
})
