import { z } from 'zod'
import { notificationChannelKinds } from '../channels/registry'

export const reminderAnchorSchema = z.enum(['due', 'scheduled_start', 'absolute'])
export const reminderChannelSchema = z.enum(['webpush', ...notificationChannelKinds] as const)

const timestampSchema = z.string()
    .trim()
    .refine((value) => !Number.isNaN(Date.parse(value)), '时间需为 ISO 8601 格式')

const offsetSecondsSchema = z.number()
    .int('偏移量必须为整数')
    .min(-31_536_000, '偏移量最长为一年')
    .max(31_536_000, '偏移量最长为一年')

export const reminderChannelsSchema = z.array(reminderChannelSchema)
    .min(1, '至少选择一个提醒通道')
    .max(5, '最多选择五个提醒通道')
    .refine((value) => new Set(value).size === value.length, '提醒通道不能重复')

const escalateAfterSecondsSchema = z.number()
    .int('升级间隔必须为整数')
    .min(0, '升级间隔不能为负数')
    .max(86_400, '升级间隔最长为一天')

function validateAnchor(
    value: { anchor?: 'due' | 'scheduled_start' | 'absolute', offsetSeconds?: number | null, absoluteAt?: string | null },
    context: z.RefinementCtx,
): void {
    if (value.anchor === undefined) {
        return
    }
    if (value.anchor === 'absolute') {
        if (!value.absoluteAt) {
            context.addIssue({
                code: 'custom',
                path: ['absoluteAt'],
                message: '绝对时间提醒需要 absoluteAt',
            })
        }
        if (value.offsetSeconds !== undefined && value.offsetSeconds !== null) {
            context.addIssue({
                code: 'custom',
                path: ['offsetSeconds'],
                message: '绝对时间提醒不能同时设置偏移量',
            })
        }
        return
    }
    if (value.offsetSeconds === undefined || value.offsetSeconds === null) {
        context.addIssue({
            code: 'custom',
            path: ['offsetSeconds'],
            message: '相对提醒需要 offsetSeconds',
        })
    }
    if (value.absoluteAt !== undefined && value.absoluteAt !== null) {
        context.addIssue({
            code: 'custom',
            path: ['absoluteAt'],
            message: '相对提醒不能同时设置绝对时间',
        })
    }
}

export const createReminderSchema = z.object({
    anchor: reminderAnchorSchema,
    offsetSeconds: offsetSecondsSchema.nullable().optional(),
    absoluteAt: timestampSchema.nullable().optional(),
    channels: reminderChannelsSchema.default(['webpush']),
    escalateAfterSeconds: escalateAfterSecondsSchema.default(300),
    enabled: z.boolean().optional(),
}).superRefine(validateAnchor)

export const updateReminderSchema = z.object({
    anchor: reminderAnchorSchema.optional(),
    offsetSeconds: offsetSecondsSchema.nullable().optional(),
    absoluteAt: timestampSchema.nullable().optional(),
    channels: reminderChannelsSchema.optional(),
    escalateAfterSeconds: escalateAfterSecondsSchema.optional(),
    enabled: z.boolean().optional(),
}).superRefine(validateAnchor).refine(
    (value) => Object.values(value).some((item) => item !== undefined),
    '至少提供一个字段',
)

export const sendTestReminderSchema = z.object({
    channel: reminderChannelSchema.default('webpush'),
})

export const REMINDER_DELIVERY_DEFAULT_LIMIT = 20
export const REMINDER_DELIVERY_MAX_LIMIT = 50

export const reminderDeliveriesQuerySchema = z.object({
    page: z.coerce.number().int('页码必须为整数').min(1, '页码必须大于 0').max(100_000, '页码过大').default(1),
    limit: z.coerce.number().int('每页条数必须为整数')
        .min(1, '每页条数必须大于 0')
        .max(REMINDER_DELIVERY_MAX_LIMIT, `每页条数最多 ${REMINDER_DELIVERY_MAX_LIMIT} 条`)
        .default(REMINDER_DELIVERY_DEFAULT_LIMIT),
})

export type CreateReminderInput = z.infer<typeof createReminderSchema>
export type UpdateReminderInput = z.infer<typeof updateReminderSchema>
export type SendTestReminderInput = z.infer<typeof sendTestReminderSchema>
export type ReminderDeliveriesQuery = z.infer<typeof reminderDeliveriesQuerySchema>
