import { z } from 'zod'
import { isValidTimeZone } from '../recurrence'

const timestampSchema = z.string()
    .trim()
    .refine((value) => !Number.isNaN(Date.parse(value)), '时间需为 ISO 8601 格式')

export const calendarQuerySchema = z.object({
    from: timestampSchema,
    to: timestampSchema,
    tz: z.string()
        .trim()
        .max(64, '时区最多 64 个字符')
        .refine(isValidTimeZone, '时区无效')
        .optional(),
}).refine((value) => Date.parse(value.from) <= Date.parse(value.to), {
    message: 'from 不能晚于 to',
    path: ['from'],
})

export type CalendarQuery = z.infer<typeof calendarQuerySchema>
