import { getDataSource } from '../../../../database'
import { deleteAttachment } from '../../../../services/attachments'
import { requireUser } from '../../../../utils/session'

/**
 * 软删除附件；文件由清理任务按保留期处理。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    const attachmentId = getRouterParam(event, 'attachmentId')
    if (!taskId || !attachmentId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务或附件 ID' })
    }
    const dataSource = await getDataSource()
    await deleteAttachment(dataSource, user.id, taskId, attachmentId)
    return { ok: true }
})
