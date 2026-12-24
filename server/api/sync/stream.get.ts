import { createEventStream } from 'h3'
import { subscribeSyncEvents } from '../../services/sync/events'
import { requireUser } from '../../utils/session'

const HEARTBEAT_MS = 15_000

/**
 * 变更通知流（SSE）：只发“ready / change / ping”信号，不携带任务内容。
 * 不可用或断线时客户端回退到 3 秒轮询。
 */
export default defineEventHandler(async (event) => {
    await requireUser(event)
    setResponseHeaders(event, {
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
    })
    const stream = createEventStream(event)
    let closed = false
    const unsubscribe = subscribeSyncEvents(() => {
        if (!closed) {
            void stream.push({ event: 'change', data: String(Date.now()) }).catch(() => undefined)
        }
    })
    const heartbeat = setInterval(() => {
        if (!closed) {
            void stream.push({ event: 'ping', data: String(Date.now()) }).catch(() => undefined)
        }
    }, HEARTBEAT_MS)

    stream.onClosed(async () => {
        closed = true
        clearInterval(heartbeat)
        unsubscribe()
        await stream.close()
    })

    void stream.push({ event: 'ready', retry: 1500, data: String(Date.now()) }).catch(() => undefined)
    return stream.send()
})
