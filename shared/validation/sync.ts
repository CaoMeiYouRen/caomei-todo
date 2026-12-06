import { z } from 'zod'

export const syncOpSchema = z.object({
    opId: z.string().trim().min(8, 'opId 过短').max(100, 'opId 过长'),
    entity: z.literal('task'),
    action: z.enum(['create', 'update', 'delete']),
    entityId: z.string().trim().min(8, 'entityId 无效').max(64, 'entityId 过长'),
    baseVersion: z.number().int().min(0).optional(),
    payload: z.record(z.string(), z.unknown()).optional(),
})

export const syncPushSchema = z.object({
    ops: z.array(syncOpSchema)
        .min(1, '至少提交一个操作')
        .max(100, '一次最多提交 100 个操作'),
})

export type SyncOpInput = z.infer<typeof syncOpSchema>
export type SyncPushInput = z.infer<typeof syncPushSchema>
