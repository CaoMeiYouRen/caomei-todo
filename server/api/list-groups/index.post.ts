import { getDataSource } from '../../database'
import { createListGroup } from '../../services/lists'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { createListGroupSchema } from '../../../shared/validation/lists'

/**
 * 新建列表分组。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const input = await readValidatedJson(event, createListGroupSchema)
    const dataSource = await getDataSource()
    return createListGroup(dataSource, user.id, input)
})
