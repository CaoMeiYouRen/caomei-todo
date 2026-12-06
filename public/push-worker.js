/* global clients */
self.addEventListener('push', (event) => {
    let payload = {}
    try {
        payload = event.data ? event.data.json() : {}
    } catch {
        payload = {}
    }
    const title = payload.title || '任务提醒'
    const options = {
        body: payload.body || '点击查看任务',
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: payload.tag || 'caomei-todo-reminder',
        data: payload.data || {},
    }
    event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
    event.notification.close()
    const data = event.notification.data || {}
    event.waitUntil((async () => {
        if (data.fireId) {
            try {
                await fetch(`/api/reminders/fires/${data.fireId}/ack`, {
                    method: 'POST',
                    credentials: 'include',
                })
            } catch {
                // ack 失败不阻塞打开任务。
            }
        }
        const targetUrl = data.url || (data.taskId ? `/tasks/${data.taskId}` : '/')
        await clients.openWindow(targetUrl)
    })())
})
