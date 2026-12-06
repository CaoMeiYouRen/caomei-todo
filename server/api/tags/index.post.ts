import { getDataSource } from '../../database'
import { createTag } from '../../services/tags'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'
import { createTagSchema } from '../../../shared/validation/tags'

/**
 * 新建或恢复同名标签；同名未删除标签直接返回。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const input = await readValidatedJson(event, createTagSchema)
    const dataSource = await getDataSource()
    return createTag(dataSource, user.id, input)
})
