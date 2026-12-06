import { getDataSource } from '../../database'
import { updateStep } from '../../services/tasks'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { updateStepSchema } from '../../../shared/validation/tasks'

/**
 * 更新步骤内容、勾选状态或排序。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少步骤 ID' })
    }
    const input = await readValidatedJson(event, updateStepSchema)
    const dataSource = await getDataSource()
    return updateStep(dataSource, user.id, id, input)
})
