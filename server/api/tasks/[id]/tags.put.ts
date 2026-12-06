import { getDataSource } from '../../../database'
import { setTaskTags } from '../../../services/tags'
import { requireUser } from '../../../utils/session'
import { readValidatedJson } from '../../../utils/validate'
import { setTaskTagsSchema } from '../../../../shared/validation/tags'

/**
 * 整体替换任务标签。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const input = await readValidatedJson(event, setTaskTagsSchema)
    const dataSource = await getDataSource()
    return setTaskTags(dataSource, user.id, taskId, input.tagIds)
})
