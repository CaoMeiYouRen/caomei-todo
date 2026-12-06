import { z } from 'zod'

const tagNameSchema = z.string()
    .trim()
    .min(1, '标签名不能为空')
    .max(40, '标签名最多 40 个字符')

const tagColorSchema = z.string()
    .regex(/^#[0-9a-fA-F]{6}$/, '颜色需为 #RRGGBB')
    .nullable()

export const createTagSchema = z.object({
    name: tagNameSchema,
    color: tagColorSchema.optional(),
})

export const updateTagSchema = z.object({
    name: tagNameSchema.optional(),
    color: tagColorSchema.optional(),
}).refine((value) => Object.values(value).some((item) => item !== undefined), '至少提供一个字段')

export const setTaskTagsSchema = z.object({
    tagIds: z.array(z.string().trim().min(1)).max(50, '单个任务最多 50 个标签'),
})

export type CreateTagInput = z.infer<typeof createTagSchema>
export type UpdateTagInput = z.infer<typeof updateTagSchema>
export type SetTaskTagsInput = z.infer<typeof setTaskTagsSchema>
