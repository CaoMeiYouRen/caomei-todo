import type { H3Event } from 'h3'
import type { ZodType } from 'zod'

/**
 * 解析并校验 JSON 请求体；错误信息取第一条 issue，便于直接展示。
 */
export async function readValidatedJson<T>(event: H3Event, schema: ZodType<T>): Promise<T> {
    const body: unknown = await readBody(event).catch(() => undefined)
    const result = schema.safeParse(body)
    if (!result.success) {
        const issue = result.error.issues[0]
        const path = issue?.path.join('.')
        throw createError({
            statusCode: 400,
            statusMessage: issue ? `${path ? `${path}: ` : ''}${issue.message}` : '请求参数无效',
        })
    }
    return result.data
}
