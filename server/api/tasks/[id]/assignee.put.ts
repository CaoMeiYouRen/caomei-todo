import { getDataSource } from '../../../database'
import { setTaskAssignee } from '../../../services/tasks'
import { requireUser } from '../../../utils/session'
import { readValidatedJson } from '../../../utils/validate'
import { setTaskAssigneeSchema } from '../../../../shared/validation/tasks'

/**
 * 指派任务给列表成员；userId 为 null 时清除指派。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const input = await readValidatedJson(event, setTaskAssigneeSchema)
    const dataSource = await getDataSource()
    return setTaskAssignee(dataSource, user.id, taskId, input.userId)
})
