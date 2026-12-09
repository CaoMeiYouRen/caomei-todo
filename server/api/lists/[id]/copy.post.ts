import { getDataSource } from '../../../database'
import { copyList } from '../../../services/lists/copy'
import { requireUser } from '../../../utils/session'
import { readValidatedJson } from '../../../utils/validate'
import { copyListSchema } from '../../../../shared/validation/lists'

/**
 * 把列表复制为操作者名下的独立副本；单次最多 1000 个任务。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const listId = getRouterParam(event, 'id')
    if (!listId) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表 ID' })
    }
    const input = await readValidatedJson(event, copyListSchema)
    const dataSource = await getDataSource()
    const result = await copyList(dataSource, user.id, listId, input.name)
    setResponseStatus(event, 201)
    return result
})
