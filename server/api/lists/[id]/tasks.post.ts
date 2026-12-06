import { getDataSource } from '../../../database'
import { createTask } from '../../../services/tasks'
import { requireUser } from '../../../utils/session'
import { readValidatedJson } from '../../../utils/validate'
import { createTaskSchema } from '../../../../shared/validation/tasks'

/**
 * 在列表内新建任务。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const listId = getRouterParam(event, 'id')
    if (!listId) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表 ID' })
    }
    const input = await readValidatedJson(event, createTaskSchema)
    const dataSource = await getDataSource()
    setResponseStatus(event, 201)
    return createTask(dataSource, user.id, listId, input)
})
