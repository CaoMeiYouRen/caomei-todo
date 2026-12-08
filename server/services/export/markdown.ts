import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { DataSource } from 'typeorm'
import { visibleListParams, visibleListSql } from '../lists/access'

interface MirrorListRow {
    id: string
    name: string
}

interface MirrorTaskRow {
    list_id: string
    title: string
    status: string
    due_at: string | null
    scheduled_start: string | null
    notes: string | null
}

export interface MarkdownWriteResult {
    written: boolean
    content: string
}

function pad(value: number): string {
    return String(value).padStart(2, '0')
}

function dateKey(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function timestampLabel(value: string): string {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) {
        return value
    }
    return `${dateKey(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function escapeMarkdown(value: string): string {
    return value
        .replace(/\r?\n/g, ' ')
        .replace(/([\\`*_{}[\]()#+\-.!|>])/g, '\\$1')
}

function taskLine(task: MirrorTaskRow): string[] {
    const checked = task.status === 'done' ? 'x' : ' '
    const lines = [`- [${checked}] ${escapeMarkdown(task.title)}`]
    if (task.due_at) {
        lines.push(`  - 到期：${timestampLabel(task.due_at)}`)
    }
    if (task.scheduled_start) {
        lines.push(`  - 计划：${timestampLabel(task.scheduled_start)}`)
    }
    if (task.notes) {
        lines.push(`  - 备注：${escapeMarkdown(task.notes)}`)
    }
    return lines
}

/**
 * 生成稳定的 Markdown 镜像：同样数据与日期得到相同字节。
 */
export async function renderTasksMarkdown(
    dataSource: DataSource,
    ownerId: string,
    date = new Date(),
): Promise<string> {
    const lists = await dataSource.query(
        `SELECT l.id, l.name FROM lists l
         WHERE ${visibleListSql('l')} AND l.deleted_at IS NULL
         ORDER BY l.sort_order ASC, l.created_at ASC`,
        visibleListParams(ownerId),
    ) as MirrorListRow[]
    const tasks = await dataSource.query(
        `SELECT t.list_id, t.title, t.status, t.due_at, t.scheduled_start, t.notes
         FROM tasks t
         JOIN lists l ON l.id = t.list_id
         WHERE ${visibleListSql('l')} AND l.deleted_at IS NULL AND t.deleted_at IS NULL
         ORDER BY l.sort_order ASC, l.created_at ASC, t.sort_order ASC, t.created_at ASC`,
        visibleListParams(ownerId),
    ) as MirrorTaskRow[]
    const byList = new Map<string, MirrorTaskRow[]>()
    for (const task of tasks) {
        const items = byList.get(task.list_id) ?? []
        items.push(task)
        byList.set(task.list_id, items)
    }

    const lines = [
        '# caomei-todo 任务镜像',
        '',
        `> 生成日期：${dateKey(date)}`,
        '',
    ]
    for (const list of lists) {
        lines.push(`## ${escapeMarkdown(list.name)}`, '')
        const items = byList.get(list.id) ?? []
        if (items.length === 0) {
            lines.push('> 暂无任务', '')
            continue
        }
        for (const task of items) {
            lines.push(...taskLine(task))
        }
        lines.push('')
    }
    return `${lines.join('\n').trimEnd()}\n`
}

/**
 * 原子写入；同一天已有镜像时跳过，避免 cron 每分钟重写。
 */
export async function writeTasksMarkdown(
    dataSource: DataSource,
    ownerId: string,
    filePath: string,
    date = new Date(),
): Promise<MarkdownWriteResult> {
    const content = await renderTasksMarkdown(dataSource, ownerId, date)
    const marker = `> 生成日期：${dateKey(date)}`
    try {
        const existing = await readFile(filePath, 'utf8')
        if (existing.includes(marker)) {
            return { written: false, content }
        }
    } catch {
        // 文件不存在时继续写入。
    }
    await mkdir(dirname(filePath), { recursive: true })
    const tempPath = `${filePath}.${process.pid}.tmp`
    await writeFile(tempPath, content, 'utf8')
    await rename(tempPath, filePath)
    return { written: true, content }
}

/**
 * tick 调用的每日镜像入口；生产默认 ./data/tasks.md，开发 / 测试默认关闭。
 */
export async function writeDailyMirror(dataSource: DataSource, date = new Date()): Promise<boolean> {
    const filePath = process.env.MARKDOWN_MIRROR_PATH?.trim()
        || (process.env.NODE_ENV === 'production' ? './data/tasks.md' : '')
    if (!filePath) {
        return false
    }
    const rows = await dataSource.query(
        'SELECT owner_id FROM lists WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1',
    ) as Array<{ owner_id: string }>
    const ownerId = rows[0]?.owner_id
    if (!ownerId) {
        return false
    }
    try {
        const result = await writeTasksMarkdown(dataSource, ownerId, filePath, date)
        return result.written
    } catch {
        // 镜像失败不阻塞提醒 tick。
        return false
    }
}
