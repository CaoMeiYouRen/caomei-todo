import { getDataSource } from '../../database'
import { buildJsonExport } from '../../services/export/json'
import { requireUser } from '../../utils/session'

/**
 * 全量 JSON 导出；包含列表、分组、任务、步骤与标签。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const dataSource = await getDataSource()
    const pkg = await buildJsonExport(dataSource, user.id)
    setHeader(event, 'Content-Type', 'application/json; charset=utf-8')
    setHeader(event, 'Content-Disposition', `attachment; filename="caomei-todo-${new Date().toISOString().slice(0, 10)}.json"`)
    return pkg
})
