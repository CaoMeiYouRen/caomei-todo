import { z } from 'zod'

export const listBackgroundKeySchema = z.strictObject({
    key: z.string().trim().min(1).max(80).nullable(),
})

export type ListBackgroundKeyInput = z.infer<typeof listBackgroundKeySchema>
