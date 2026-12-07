import { getDataSource } from '../../../database'
import { listRunsForTask } from '../../../services/ai/runs'
import { requireUser } from '../../../utils/session'

/**
 * 任务 owner 查看该任务的运行记录。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const dataSource = await getDataSource()
    return listRunsForTask(dataSource, user.id, taskId)
})
