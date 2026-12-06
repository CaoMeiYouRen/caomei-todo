import { getDataSource } from '../../database'
import { buildIcs } from '../../services/export/ics'
import { buildJsonExport } from '../../services/export/json'
import { requireUser } from '../../utils/session'

/**
 * ICS VTODO 导出；可作为 Thunderbird 等客户端的只读副本。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const dataSource = await getDataSource()
    const pkg = await buildJsonExport(dataSource, user.id)
    setHeader(event, 'Content-Type', 'text/calendar; charset=utf-8')
    setHeader(event, 'Content-Disposition', 'attachment; filename="caomei-todo.ics"')
    return buildIcs(pkg)
})
