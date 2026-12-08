import { getDataSource } from '../../database'
import { redeemListInvite } from '../../services/lists/invites'
import { requireUser } from '../../utils/session'
import { checkInviteRedeemRate, pruneInviteRateWindows } from '../../utils/invite-rate-limit'
import { readValidatedJson } from '../../utils/validate'
import { redeemListInviteSchema } from '../../../shared/validation/lists'

/**
 * 兑换邀请码加入共享列表。
 */
export default defineEventHandler(async (event) => {
    const user = await requireUser(event)
    const ip = getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'
    pruneInviteRateWindows()
    checkInviteRedeemRate({ userId: user.id, ip })
    const input = await readValidatedJson(event, redeemListInviteSchema)
    const dataSource = await getDataSource()
    return redeemListInvite(dataSource, user.id, input.code)
})
