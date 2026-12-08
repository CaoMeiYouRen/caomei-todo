import { getDataSource } from '../../../../database'
import { readAttachment } from '../../../../services/attachments'
import { requireUser } from '../../../../utils/session'

/**
 * 下载附件；始终以 attachment 下发并禁止嗅探。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    const attachmentId = getRouterParam(event, 'attachmentId')
    if (!taskId || !attachmentId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务或附件 ID' })
    }
    const dataSource = await getDataSource()
    const file = await readAttachment(dataSource, user.id, taskId, attachmentId)
    setHeader(event, 'Content-Type', file.mime)
    const asciiName = file.filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
    setHeader(event, 'Content-Disposition', `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`)
    setHeader(event, 'X-Content-Type-Options', 'nosniff')
    setHeader(event, 'Cache-Control', 'private, no-store')
    return file.buffer
})
