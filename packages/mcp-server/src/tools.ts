import type { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod/v4'
import type { TodoApi } from './api'

export const TOOL_NAMES = [
    'tasks_list',
    'tasks_create',
    'tasks_update',
    'tasks_complete',
    'tasks_search',
    'tasks_agenda',
    'lists_overview',
] as const

const taskStatus = z.enum(['todo', 'doing', 'blocked_on_agent', 'awaiting_human', 'done', 'cancelled'])

const artifactSchema = z.object({
    kind: z.enum(['url', 'file', 'summary', 'diff']),
    label: z.string().min(1).max(200),
    location: z.string().min(1),
})

function textResult(value: unknown): { content: Array<{ type: 'text', text: string }> } {
    const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
    return { content: [{ type: 'text', text }] }
}

/**
 * 单一工具注册表；stdio 与 HTTP 共用。
 */
export function registerTools(server: McpServer, api: TodoApi): void {
    server.registerTool(
        'tasks_list',
        {
            description: '按状态、列表或到期时间查询任务，返回精简任务列表。',
            inputSchema: z.object({
                status: taskStatus.optional(),
                listId: z.string().optional(),
                dueBefore: z.string().optional().describe('ISO 8601 时间；返回该时间之前到期的任务'),
                limit: z.number().int().min(1).max(100).optional(),
            }),
        },
        async (input) => textResult(await api.listTasks(input)),
    )

    server.registerTool(
        'tasks_create',
        {
            description: '创建任务；clientRequestId 相同则重复调用不会创建重复任务。',
            inputSchema: z.object({
                clientRequestId: z.string().min(1).describe('调用方生成的幂等键'),
                title: z.string().min(1).max(500),
                listId: z.string().optional(),
                notes: z.string().max(20_000).optional(),
                dueAt: z.string().optional(),
                scheduledStart: z.string().optional(),
                myDayOn: z.string().optional().describe('YYYY-MM-DD'),
            }),
        },
        async (input) => textResult(await api.createTask(input)),
    )

    server.registerTool(
        'tasks_update',
        {
            description: '更新任务白名单字段，并可追加 URL / 文件 / 摘要 / diff 产出物。',
            inputSchema: z.object({
                taskId: z.string().min(1),
                title: z.string().min(1).max(500).optional(),
                notes: z.string().max(20_000).optional(),
                dueAt: z.string().optional(),
                importance: z.number().int().min(0).max(1).optional(),
                artifacts: z.array(artifactSchema).max(20).optional(),
            }),
        },
        async ({ taskId, ...input }) => textResult(await api.updateTask(taskId, input)),
    )

    server.registerTool(
        'tasks_complete',
        {
            description: '提交任务完成；agent 只能把任务转为 awaiting_human，等待人类验收。',
            inputSchema: z.object({
                taskId: z.string().min(1),
                occurrenceAt: z.string().optional().describe('重复任务本次 occurrence 的时间'),
            }),
        },
        async ({ taskId, ...input }) => textResult(await api.completeTask(taskId, input)),
    )

    server.registerTool(
        'tasks_search',
        {
            description: '按标题、备注或标签搜索任务。',
            inputSchema: z.object({
                query: z.string().min(1),
                limit: z.number().int().min(1).max(100).optional(),
            }),
        },
        async (input) => textResult(await api.searchTasks(input)),
    )

    server.registerTool(
        'tasks_agenda',
        {
            description: '今日 / 本周概览，直接返回“今天几条、逾期几条、逾期是哪条”的结论。',
            inputSchema: z.object({
                today: z.string().optional().describe('YYYY-MM-DD；缺省用服务器本地日期'),
            }),
        },
        async (input) => {
            const result = await api.agenda(input)
            const summary = (result as { summary?: unknown } | null)?.summary
            return textResult(typeof summary === 'string' ? summary : result)
        },
    )

    server.registerTool(
        'lists_overview',
        {
            description: '一次返回列表与计数，减少往返。',
            inputSchema: z.object({}),
        },
        async () => textResult(await api.listsOverview()),
    )
}
