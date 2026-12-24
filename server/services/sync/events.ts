import { EventEmitter } from 'node:events'

const bus = new EventEmitter()
bus.setMaxListeners(0)

export function subscribeSyncEvents(listener: () => void): () => void {
    bus.on('change', listener)
    return () => {
        bus.off('change', listener)
    }
}

/**
 * 单实例 SQLite 下的同步提醒：只广播“有新变更”信号，不携带任何实体内容。
 * 客户端收到后按自身权限调用 /api/sync/pull 过滤可见变更。
 */
export function publishSyncChange(): void {
    bus.emit('change')
}
