import { createReadStream } from 'node:fs'
import { basename } from 'node:path'
import { sendStream } from 'h3'
import { getDataSource } from '../../../../database'
import { resolveArtifactFile } from '../../../../services/ai/artifacts'
import { requireUser } from '../../../../utils/session'

/**
 * 下载 file 产出物；必须通过任务 owner 校验。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const taskId = getRouterParam(event, 'id')
    const artifactId = getRouterParam(event, 'artifactId')
    if (!taskId || !artifactId) {
        throw createError({ statusCode: 400, statusMessage: '缺少任务或产出物 ID' })
    }
    const dataSource = await getDataSource()
    const file = await resolveArtifactFile(dataSource, user.id, taskId, artifactId)
    const filename = basename(file.path).replace(/["\r\n]/g, '')
    setHeader(event, 'Content-Disposition', `attachment; filename="${filename}"`)
    setHeader(event, 'Content-Type', 'application/octet-stream')
    return sendStream(event, createReadStream(file.path))
})
