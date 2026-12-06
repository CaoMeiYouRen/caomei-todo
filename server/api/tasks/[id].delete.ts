import { getDataSource } from '../../database'
import { deleteTask } from '../../services/tasks'
import { requireUser } from '../../utils/session'

/**
 * 软删除任务。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const dataSource = await getDataSource()
    await deleteTask(dataSource, user.id, id)
    return { ok: true }
})
