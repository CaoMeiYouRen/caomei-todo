import { getDataSource } from '../../database'
import { importIcs } from '../../services/import/ics'
import { icsImportApplySchema } from '../../../shared/validation/ics-import'
import { requireUser } from '../../utils/session'
import { readValidatedJson } from '../../utils/validate'

/**
 * 应用 ICS 导入；整批事务，冲突按 update / skip / create 处理。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const input = await readValidatedJson(event, icsImportApplySchema)
    const dataSource = await getDataSource()
    return importIcs(dataSource, user.id, {
        text: input.text,
        timeZone: input.tz ?? 'UTC',
        listId: input.listId,
        strategy: input.strategy,
    })
})
