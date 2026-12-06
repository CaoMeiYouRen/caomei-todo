import { getDataSource } from '../../database'
import { updateTag } from '../../services/tags'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { updateTagSchema } from '../../../shared/validation/tags'

/**
 * 重命名标签或修改颜色。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少标签 ID' })
    }
    const input = await readValidatedJson(event, updateTagSchema)
    const dataSource = await getDataSource()
    return updateTag(dataSource, user.id, id, input)
})
