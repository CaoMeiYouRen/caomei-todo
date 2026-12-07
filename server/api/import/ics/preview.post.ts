import { getDataSource } from '../../../database'
import { previewIcsImport } from '../../../services/import/ics'
import { icsImportPreviewSchema } from '../../../../shared/validation/ics-import'
import { requireUser } from '../../../utils/session'
import { readValidatedJson } from '../../../utils/validate'

/**
 * ICS 导入预览：解析并比对冲突，不写库。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const input = await readValidatedJson(event, icsImportPreviewSchema)
    const dataSource = await getDataSource()
    return previewIcsImport(dataSource, user.id, input.text, input.tz ?? 'UTC')
})
