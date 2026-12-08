import { readdir, stat, unlink } from 'node:fs/promises'
import type { DataSource } from 'typeorm'
import { attachmentDir, resolveAttachmentPath } from './index'

const BATCH_LIMIT = 200
const STORAGE_KEY_PATTERN = /^[0-9a-f-]{36}\.[a-z0-9]{1,10}$/

export interface AttachmentCleanupResult {
    deleted: number
    failed: number
    orphans: number
}

function errorCode(error: unknown): string {
    return (error as { code?: string }).code ?? ''
}

/**
 * 清理软删除超过保留期的附件与目录中的孤儿文件；未过期数据不动。
 *
 * 文件删除失败（权限 / 占用）时保留索引，下轮重试；仅 ENOENT 视为已删除。
 */
export async function cleanupExpiredAttachments(
    dataSource: DataSource,
    now = new Date(),
    options: { storageDir?: string, keepDays?: number, orphanScan?: boolean } = {},
): Promise<AttachmentCleanupResult> {
    const keepDays = options.keepDays ?? Number(process.env.ATTACHMENT_RETENTION_DAYS ?? 30)
    const cutoff = new Date(now.getTime() - keepDays * 24 * 3_600_000).toISOString()
    const directory = attachmentDir(options.storageDir)
    const rows: Array<{ id: string, storage_key: string }> = await dataSource.query(
        `SELECT id, storage_key FROM attachments
         WHERE deleted_at IS NOT NULL AND deleted_at <= ?
         ORDER BY deleted_at ASC LIMIT ?`,
        [cutoff, BATCH_LIMIT],
    )
    let deleted = 0
    let failed = 0
    for (const row of rows) {
        const path = resolveAttachmentPath(directory, row.storage_key)
        if (!path) {
            failed += 1
            console.warn('[attachment-cleanup] storage_key 越界', row.id)
            continue
        }
        try {
            await unlink(path)
        } catch (error) {
            if (errorCode(error) !== 'ENOENT') {
                failed += 1
                console.warn('[attachment-cleanup] 删除文件失败', errorCode(error) || 'unknown')
                continue
            }
        }
        await dataSource.query('DELETE FROM attachments WHERE id = ?', [row.id])
        deleted += 1
    }

    let orphans = 0
    if (options.orphanScan ?? process.env.NODE_ENV !== 'test') {
        try {
            const known = new Set(
                (await dataSource.query('SELECT storage_key FROM attachments') as Array<{ storage_key: string }>)
                    .map((row) => row.storage_key),
            )
            const cutoffTime = new Date(now.getTime() - keepDays * 24 * 3_600_000).getTime()
            for (const filename of await readdir(directory)) {
                if (known.has(filename) || !STORAGE_KEY_PATTERN.test(filename)) {
                    continue
                }
                const path = resolveAttachmentPath(directory, filename)
                if (!path) {
                    continue
                }
                try {
                    const info = await stat(path)
                    if (info.isFile() && info.mtimeMs < cutoffTime) {
                        await unlink(path)
                        orphans += 1
                    }
                } catch {
                // 并发删除或不可读时跳过。
                }
            }
        } catch {
        // 目录不存在时视为没有附件。
        }
    }

    return { deleted, failed, orphans }
}
