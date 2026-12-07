import { getDataSource } from '../../../database'
import { confirmAssignment } from '../../../services/ai/state'
import { requireUser } from '../../../utils/session'

/**
 * 人类确认验收：awaiting_human → done。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const dataSource = await getDataSource()
    return confirmAssignment(dataSource, user.id, taskId)
})
