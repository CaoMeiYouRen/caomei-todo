import { getDataSource } from '../../../database'
import { listArtifacts } from '../../../services/ai/artifacts'
import { requireUser } from '../../../utils/session'

/**
 * 任务 owner 查看产出物。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const dataSource = await getDataSource()
    return listArtifacts(dataSource, user.id, taskId)
})
