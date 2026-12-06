import { getDataSource } from '../../database'
import { updateList } from '../../services/lists'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { updateListSchema } from '../../../shared/validation/lists'

/**
 * 更新列表名称、颜色、图标、分组或排序。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表 ID' })
    }
    const input = await readValidatedJson(event, updateListSchema)
    const dataSource = await getDataSource()
    return updateList(dataSource, user.id, id, input)
})
