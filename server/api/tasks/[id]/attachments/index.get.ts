import { getDataSource } from '../../../../database'
import { listAttachments } from '../../../../services/attachments'
import { requireUser } from '../../../../utils/session'

/**
 * 任务附件列表。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    if (!taskId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务 ID' })
    }
    const dataSource = await getDataSource()
    return listAttachments(dataSource, user.id, taskId)
})
