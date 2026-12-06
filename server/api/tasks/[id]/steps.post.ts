import { getDataSource } from '../../../database'
import { createStep } from '../../../services/tasks'
import { requireUser } from '../../../utils/session'
import { readValidatedJson } from '../../../utils/validate'
import { createStepSchema } from '../../../../shared/validation/tasks'

/**
 * 在任务下新增步骤。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const input = await readValidatedJson(event, createStepSchema)
    const dataSource = await getDataSource()
    setResponseStatus(event, 201)
    return createStep(dataSource, user.id, taskId, input)
})
