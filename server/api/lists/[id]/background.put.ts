import { getDataSource } from '../../../database'
import { setListBackground } from '../../../services/list-backgrounds'
import { requireUser } from '../../../utils/session'
import { readValidatedJson } from '../../../utils/validate'
import { listBackgroundKeySchema } from '../../../../shared/validation/list-backgrounds'

/**
 * 设置预设背景或清空（key=null）；仅 owner / editor 可操作。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const listId = getRouterParam(event, 'id')
    if (!listId) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表 ID' })
    }
    const input = await readValidatedJson(event, listBackgroundKeySchema)
    const dataSource = await getDataSource()
    const backgroundKey = await setListBackground(dataSource, user.id, listId, input.key)
    return { backgroundKey }
})
