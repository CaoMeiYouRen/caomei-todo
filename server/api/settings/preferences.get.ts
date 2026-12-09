import { getDataSource } from '../../database'
import { getUserSettings } from '../../services/preferences'
import { requireUser } from '../../utils/session'

/**
 * 常规偏好：单次读取全部白名单设置，缺失值由服务端回退默认。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const dataSource = await getDataSource()
    return { settings: await getUserSettings(dataSource, user.id) }
})
