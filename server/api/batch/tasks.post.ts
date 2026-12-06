import { getDataSource } from '../../database'
import { batchTasks } from '../../services/batch'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { batchTasksSchema } from '../../../shared/validation/batch'

/**
 * 批量完成 / 取消完成 / 删除 / 移动 / 增删标签。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const input = await readValidatedJson(event, batchTasksSchema)
    const dataSource = await getDataSource()
    return batchTasks(dataSource, user.id, input)
})
