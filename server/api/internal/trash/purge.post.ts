import { getDataSource } from '../../../database'
import { purgeExpiredTrash } from '../../../services/trash/cleanup'
import { assertCronSecret } from '../../../utils/cron'

/**
 * 回收站物理清理；`?dryRun=1` 只返回将删除的计数，不写库。
 */
export default defineEventHandler(async (event) => {
    assertCronSecret(event)
    const query = getQuery(event)
    const raw = Array.isArray(query.dryRun) ? query.dryRun[0] : query.dryRun
    const dryRun = String(raw ?? '') === '1' || String(raw ?? '') === 'true'
    const dataSource = await getDataSource()
    return purgeExpiredTrash(dataSource, new Date(), undefined, { dryRun })
})
