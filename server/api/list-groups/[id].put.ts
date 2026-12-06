import { getDataSource } from '../../database'
import { updateListGroup } from '../../services/lists'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { updateListGroupSchema } from '../../../shared/validation/lists'

/**
 * 更新分组名称或排序。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少分组 ID' })
    }
    const input = await readValidatedJson(event, updateListGroupSchema)
    const dataSource = await getDataSource()
    return updateListGroup(dataSource, user.id, id, input)
})
