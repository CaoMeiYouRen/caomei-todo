import { z } from 'zod'

export const pushSubscriptionSchema = z.object({
    endpoint: z.string().trim().url('订阅地址必须是 URL').max(2000, '订阅地址过长'),
    keys: z.object({
        p256dh: z.string().trim().min(1, '缺少 p256dh').max(500),
        auth: z.string().trim().min(1, '缺少 auth').max(500),
    }),
    userAgent: z.string().trim().max(1000).optional(),
})

export const deletePushSubscriptionSchema = z.object({
    endpoint: z.string().trim().url('订阅地址必须是 URL').max(2000, '订阅地址过长'),
})

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>
export type DeletePushSubscriptionInput = z.infer<typeof deletePushSubscriptionSchema>
