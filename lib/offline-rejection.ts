import type { SyncRejectionCode } from '~~/shared/types/sync'

export interface RejectionLike {
    listId: string | null
    code: SyncRejectionCode
}

/**
 * 只有“列表访问失效”才值得引导返回列表：
 * - 列表仍在本地可见缓存中时，403 / 404 都只是单个写操作被拒，不能丢弃整列表队列；
 * - 列表已不可见（快照已移除）且拒绝为权限 / 不存在时，才提供返回入口。
 */
export function isRecoverableRejection(item: RejectionLike, visibleListIds: ReadonlySet<string>): boolean {
    if (!item.listId || visibleListIds.has(item.listId)) {
        return false
    }
    return item.code === 'forbidden' || item.code === 'not_found'
}

export function recoverableListIds(
    rejections: readonly RejectionLike[],
    visibleListIds: ReadonlySet<string>,
): string[] {
    const ids = new Set<string>()
    for (const item of rejections) {
        if (item.listId && isRecoverableRejection(item, visibleListIds)) {
            ids.add(item.listId)
        }
    }
    return [...ids]
}
