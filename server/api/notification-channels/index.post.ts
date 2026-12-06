import { getDataSource } from '../../database'
import { createChannel } from '../../services/channels'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { notificationChannelSchema } from '../../../shared/validation/channels'

/**
 * 新增外部推送通道；配置由服务端加密存储。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const input = await readValidatedJson(event, notificationChannelSchema)
    const dataSource = await getDataSource()
    setResponseStatus(event, 201)
    return createChannel(dataSource, user.id, input)
})
