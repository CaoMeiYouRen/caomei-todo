import { getDataSource } from '../../database'
import { importJsonPackage } from '../../services/export/json'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { importRequestSchema } from '../../../shared/validation/export'

/**
 * JSON 导入；replace=true 时先清空当前用户的列表、任务与标签。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const input = await readValidatedJson(event, importRequestSchema)
    const dataSource = await getDataSource()
    return importJsonPackage(dataSource, user.id, input.package, input.replace ?? false)
})
