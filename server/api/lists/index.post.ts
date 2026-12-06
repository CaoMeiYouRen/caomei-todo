import { getDataSource } from '../../database'
import { createList } from '../../services/lists'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { createListSchema } from '../../../shared/validation/lists'

/**
 * 新建列表。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const input = await readValidatedJson(event, createListSchema)
    const dataSource = await getDataSource()
    return createList(dataSource, user.id, input)
})
