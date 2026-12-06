import { getDataSource } from '../../database'
import { updateChannel } from '../../services/channels'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { notificationChannelSchema } from '../../../shared/validation/channels'

/**
 * 更新外部推送通道。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const id = getRouterParam(event, 'id')
    if (!id) {
        throw createError({ statusCode: 400, statusMessage: '缺少通道 ID' })
    }
    const input = await readValidatedJson(event, notificationChannelSchema)
    const dataSource = await getDataSource()
    return updateChannel(dataSource, user.id, id, input)
})
