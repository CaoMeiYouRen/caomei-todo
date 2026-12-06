import { z } from 'zod'
import {
    notificationChannelKinds,
    validateChannelConfig,
    type NotificationChannelKind,
} from '../channels/registry'

export const notificationChannelKindSchema = z.enum(notificationChannelKinds)

const configValueSchema = z.union([z.string(), z.number(), z.boolean()])

export const notificationChannelSchema = z.object({
    kind: notificationChannelKindSchema,
    enabled: z.boolean().optional(),
    config: z.record(z.string(), configValueSchema).default({}),
}).superRefine((value, context) => {
    for (const message of validateChannelConfig(value.kind as NotificationChannelKind, value.config)) {
        context.addIssue({
            code: 'custom',
            path: ['config'],
            message,
        })
    }
})

export type NotificationChannelInput = z.infer<typeof notificationChannelSchema>
