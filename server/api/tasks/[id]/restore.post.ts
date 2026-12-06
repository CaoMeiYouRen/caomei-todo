import { getDataSource } from '../../../database'
import { restoreTask } from '../../../services/tasks'
import { requireUser } from '../../../utils/session'

/**
 * 恢复软删除的任务。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const dataSource = await getDataSource()
    return restoreTask(dataSource, user.id, id)
})
