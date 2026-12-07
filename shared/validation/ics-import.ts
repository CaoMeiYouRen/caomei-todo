import { z } from 'zod'
import { isValidTimeZone } from '../recurrence'

const timeZoneSchema = z.string()
    .trim()
    .max(64)
    .refine(isValidTimeZone, '时区无效')
    .optional()

export const icsImportPreviewSchema = z.object({
    text: z.string().min(1, 'ICS 内容不能为空').max(5_000_000, 'ICS 文件过大'),
    tz: timeZoneSchema,
})

export const icsImportApplySchema = icsImportPreviewSchema.extend({
    listId: z.string().min(1, '请选择目标列表'),
    strategy: z.enum(['update', 'skip', 'create']),
})

export type IcsImportApplyInput = z.infer<typeof icsImportApplySchema>
