import { getDataSource } from '../../../database'
import { uploadListBackground, validateDeclaredLength } from '../../../services/list-backgrounds'
import { assertListRole } from '../../../services/lists/permissions'
import { requireUser } from '../../../utils/session'

/**
 * 上传自定义背景（multipart，字段名 file）；仅 JPEG / PNG / WebP 且 ≤5MB。
 * 先鉴权再读 body，并要求 Content-Length，避免未授权请求触发无上限缓冲。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const listId = getRouterParam(event, 'id')
    if (!listId) {
        throw createError({ statusCode: 400, statusMessage: '缺少列表 ID' })
    }
    const dataSource = await getDataSource()
    await assertListRole(dataSource, user.id, listId, 'editor')

    validateDeclaredLength(getHeader(event, 'content-length'))

    const form = await readMultipartFormData(event)
    const file = form?.find((item) => item.name === 'file')
    if (!file) {
        throw createError({ statusCode: 400, statusMessage: '缺少文件' })
    }
    const backgroundKey = await uploadListBackground(dataSource, user.id, listId, { buffer: file.data })
    setResponseStatus(event, 201)
    return { backgroundKey }
})
