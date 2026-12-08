import { z } from 'zod'

export const shareNotifyPreferenceSchema = z.object({
    enabled: z.boolean(),
})

export type ShareNotifyPreferenceInput = z.infer<typeof shareNotifyPreferenceSchema>
