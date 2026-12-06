import { getDataSource } from '../../database'
import { clearTrash } from '../../services/trash'
import { requireUser } from '../../utils/session'

/**
 * 永久清空回收站。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const dataSource = await getDataSource()
    return clearTrash(dataSource, user.id)
})
