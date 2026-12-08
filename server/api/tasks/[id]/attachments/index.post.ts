import { getDataSource } from '../../../../database'
import { createAttachment } from '../../../../services/attachments'
import { getTaskAccess } from '../../../../services/lists/access'
import { requireUser } from '../../../../utils/session'

/**
 * 上传附件（multipart，字段名 file）；单个上限 20MB。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const declaredLength = Number(getHeader(event, 'content-length') ?? 0)
    if (Number.isFinite(declaredLength) && declaredLength > 21 * 1024 * 1024) {
        throw createError({ statusCode: 400, statusMessage: '单个附件不能超过 20MB' })
    }
    const dataSource = await getDataSource()
    await getTaskAccess(dataSource, user.id, taskId, 'editor')
    const form = await readMultipartFormData(event)
    const file = form?.find((item) => item.name === 'file')
    if (!file) {
        throw createError({ statusCode: 400, statusMessage: '缺少文件' })
    }
    return createAttachment(dataSource, user.id, taskId, {
        buffer: file.data,
        filename: file.filename ?? 'file',
        mime: file.type ?? 'application/octet-stream',
    })
})
