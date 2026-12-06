import { z } from 'zod'

const nameSchema = z.string()
    .trim()
    .min(1, '名称不能为空')
    .max(120, '名称最多 120 个字符')

const colorSchema = z.string()
    .regex(/^#[0-9a-fA-F]{6}$/, '颜色需为 #RRGGBB')
    .nullable()

const iconSchema = z.string()
    .trim()
    .max(32, '图标最多 32 个字符')
    .nullable()

const sortOrderSchema = z.number()
    .int('排序值必须为整数')
    .min(-1_000_000, '排序值过小')
    .max(1_000_000, '排序值过大')

export const listGroupIdSchema = z.string()
    .trim()
    .min(1, '分组 ID 不能为空')
    .nullable()

export const createListSchema = z.object({
    name: nameSchema,
    color: colorSchema.optional(),
    icon: iconSchema.optional(),
    groupId: listGroupIdSchema.optional(),
})

export const updateListSchema = z.object({
    name: nameSchema.optional(),
    color: colorSchema.optional(),
    icon: iconSchema.optional(),
    groupId: listGroupIdSchema.optional(),
    sortOrder: sortOrderSchema.optional(),
    sortMode: z.enum(['manual', 'due', 'importance', 'alpha', 'created']).optional(),
}).refine((value) => Object.values(value).some((item) => item !== undefined), '至少提供一个字段')

export const createListGroupSchema = z.object({
    name: nameSchema,
})

export const updateListGroupSchema = z.object({
    name: nameSchema.optional(),
    sortOrder: sortOrderSchema.optional(),
}).refine((value) => Object.values(value).some((item) => item !== undefined), '至少提供一个字段')

export type CreateListInput = z.infer<typeof createListSchema>
export type UpdateListInput = z.infer<typeof updateListSchema>
export type CreateListGroupInput = z.infer<typeof createListGroupSchema>
export type UpdateListGroupInput = z.infer<typeof updateListGroupSchema>
