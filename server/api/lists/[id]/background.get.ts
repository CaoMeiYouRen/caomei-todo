import { getDataSource } from '../../../database'
import { readListBackground } from '../../../services/list-backgrounds'
import { requireUser } from '../../../utils/session'

/**
 * 读取自定义背景文件；预设走静态资源，不存在或已清除时 404。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const listId = getRouterParam(event, 'id')
    if (!listId) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表 ID' })
    }
    const dataSource = await getDataSource()
    const background = await readListBackground(dataSource, user.id, listId)
    if (!background) {
        throw createError({ statusCode: 404, statusMessage: '背景不存在' })
    }
    setHeader(event, 'content-type', background.mime)
    setHeader(event, 'cache-control', 'private, max-age=300')
    return background.buffer
})
