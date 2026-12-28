import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { verifyPassword } from 'better-auth/crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
    USER_MAINTENANCE_EXIT_CODES,
    resolveMutationConfirmation,
} from '../../../server/services/users/maintenance'
import { runUserMaintenanceCli } from '../../../scripts/user-maintenance'

const NOW = new Date('2026-12-25T12:00:00.000Z')

const SENSITIVE = {
    passwordHash: 'SYNTHETIC_PASSWORD_HASH_DO_NOT_LEAK',
    sessionToken: 'SYNTHETIC_SESSION_TOKEN_DO_NOT_LEAK',
    verificationValue: 'SYNTHETIC_VERIFICATION_VALUE_DO_NOT_LEAK',
    taskTitle: 'SYNTHETIC_TASK_TITLE_DO_NOT_LEAK',
    taskNotes: 'SYNTHETIC_TASK_NOTES_DO_NOT_LEAK',
    attachmentKey: 'SYNTHETIC_ATTACHMENT_KEY_DO_NOT_LEAK',
}

const USER_COLUMNS = `"id" text PRIMARY KEY NOT NULL, "name" text NOT NULL, "email" text NOT NULL UNIQUE,
    "emailVerified" integer NOT NULL, "image" text, "createdAt" date NOT NULL, "updatedAt" date NOT NULL`

const SESSION_COLUMNS = `"id" text PRIMARY KEY NOT NULL, "expiresAt" date NOT NULL, "token" text NOT NULL UNIQUE,
    "createdAt" date NOT NULL, "updatedAt" date NOT NULL, "ipAddress" text, "userAgent" text, "userId" text NOT NULL`

function createSchemaSql(options: { missingUserColumn?: boolean } = {}): string {
    const userColumns = options.missingUserColumn
        ? USER_COLUMNS.replace(', "createdAt" date NOT NULL', '')
        : USER_COLUMNS
    return `
        CREATE TABLE "user" (${userColumns});
        CREATE TABLE "session" (${SESSION_COLUMNS});
        CREATE TABLE "account" (
            "id" text PRIMARY KEY NOT NULL, "accountId" text NOT NULL, "providerId" text NOT NULL,
            "userId" text NOT NULL, "password" text, "createdAt" date NOT NULL, "updatedAt" date NOT NULL
        );
        CREATE TABLE "verification" (
            "id" text PRIMARY KEY NOT NULL, "identifier" text NOT NULL, "value" text NOT NULL,
            "expiresAt" date NOT NULL, "createdAt" date NOT NULL, "updatedAt" date NOT NULL
        );
        CREATE TABLE "tasks" ("id" text PRIMARY KEY NOT NULL, "title" text NOT NULL, "notes" text);
        CREATE TABLE "attachments" ("id" text PRIMARY KEY NOT NULL, "storage_key" text NOT NULL);
    `
}

function seedUsers(db: Database.Database): void {
    const users = [
        ['u-1', 'Alpha User', 'alpha@example.com', 0, '2026-12-01T00:00:00.000Z', '2026-12-02T00:00:00.000Z'],
        ['u-2', 'Beta User', 'Beta@Example.com', 1, '2026-12-03T00:00:00.000Z', '2026-12-04T00:00:00.000Z'],
        ['u-3', 'Gamma User', 'gamma@example.com', 0, '2026-12-05T00:00:00.000Z', '2026-12-06T00:00:00.000Z'],
    ]
    const insertUser = db.prepare(
        `INSERT INTO "user" ("id", "name", "email", "emailVerified", "image", "createdAt", "updatedAt")
         VALUES (?, ?, ?, ?, NULL, ?, ?)`,
    )
    for (const user of users) {
        insertUser.run(...user)
    }
    const insertSession = db.prepare(
        `INSERT INTO "session" ("id", "expiresAt", "token", "createdAt", "updatedAt", "ipAddress", "userAgent", "userId")
         VALUES (?, ?, ?, ?, ?, '', '', ?)`,
    )
    insertSession.run('s-1', '2027-01-24T00:00:00.000Z', SENSITIVE.sessionToken, '2026-12-05T00:00:00.000Z', '2026-12-05T00:00:00.000Z', 'u-1')
    insertSession.run('s-2', '2026-12-01T00:00:00.000Z', 'synthetic-expired-token', '2026-11-01T00:00:00.000Z', '2026-11-01T00:00:00.000Z', 'u-1')
    insertSession.run('s-3', '2027-02-01T00:00:00.000Z', 'synthetic-token-2', '2026-12-04T00:00:00.000Z', '2026-12-04T00:00:00.000Z', 'u-2')
    db.prepare(
        `INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run('account-1', 'u-1', 'credential', 'u-1', SENSITIVE.passwordHash, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')
    db.prepare(
        `INSERT INTO "verification" ("id", "identifier", "value", "expiresAt", "createdAt", "updatedAt")
         VALUES (?, ?, ?, ?, ?, ?)`,
    ).run('verification-1', 'alpha@example.com', SENSITIVE.verificationValue, '2027-01-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')
    db.prepare('INSERT INTO "tasks" ("id", "title", "notes") VALUES (?, ?, ?)')
        .run('task-1', SENSITIVE.taskTitle, SENSITIVE.taskNotes)
    db.prepare('INSERT INTO "attachments" ("id", "storage_key") VALUES (?, ?)')
        .run('attachment-1', SENSITIVE.attachmentKey)
}

function seedDatabase(
    path: string,
    options: { disabledColumn?: boolean, missingUserColumn?: boolean, wal?: boolean } = {},
): Database.Database {
    const db = new Database(path)
    if (options.wal) {
        db.pragma('journal_mode = WAL')
    }
    db.exec(createSchemaSql(options))
    if (options.disabledColumn) {
        db.exec('ALTER TABLE "user" ADD COLUMN "disabled" integer NOT NULL DEFAULT 0')
    }
    seedUsers(db)
    return db
}

function captureIo() {
    const logs: string[] = []
    const errors: string[] = []
    return {
        io: {
            log: (message: string) => logs.push(message),
            error: (message: string) => errors.push(message),
        },
        logs,
        errors,
        allOutput: () => [...logs, ...errors].join('\n'),
    }
}

function fileState(path: string): { hash: string, mtimeMs: number, size: number } {
    const stat = statSync(path)
    return {
        hash: createHash('sha256').update(readFileSync(path)).digest('hex'),
        mtimeMs: stat.mtimeMs,
        size: stat.size,
    }
}

function tableCounts(path: string): Record<string, number> {
    const db = new Database(path, { readonly: true })
    try {
        const tables = ['user', 'session', 'account', 'verification', 'tasks', 'attachments']
        return Object.fromEntries(tables.map((table) => [
            table,
            Number((db.prepare(`SELECT COUNT(*) AS count FROM "${table}"`).get() as { count: number }).count),
        ]))
    } finally {
        db.close()
    }
}

function readUserRows(path: string): Array<{ id: string, disabled?: number }> {
    const db = new Database(path, { readonly: true })
    try {
        return db.prepare('SELECT "id" AS id, "disabled" AS disabled FROM "user" ORDER BY "id"').all() as Array<{ id: string, disabled?: number }>
    } finally {
        db.close()
    }
}

function readSessionOwners(path: string): string[] {
    const db = new Database(path, { readonly: true })
    try {
        return db.prepare('SELECT "userId" AS userId FROM "session" ORDER BY "id"').all()
            .map((row) => String((row as { userId: string }).userId))
    } finally {
        db.close()
    }
}

function readCredentialPasswords(path: string): Array<{ userId: string, password: string }> {
    const db = new Database(path, { readonly: true })
    try {
        return db.prepare(
            'SELECT "userId" AS userId, "password" AS password FROM "account" WHERE "providerId" = ? ORDER BY "userId"',
        ).all('credential') as Array<{ userId: string, password: string }>
    } finally {
        db.close()
    }
}

let root: string
let databasePath: string

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'caomei-user-maintenance-'))
    databasePath = join(root, 'app.sqlite')
})

afterEach(async () => {
    await rm(root, { recursive: true, force: true })
})

describe('维护者 CLI 只读盘点', () => {
    it('list 只输出白名单用户元数据与会话计数，不泄露敏感字段或修改数据库', async () => {
        const db = seedDatabase(databasePath)
        db.close()
        const beforeState = fileState(databasePath)
        const beforeFiles = readdirSync(root).sort()
        const capture = captureIo()

        const code = await runUserMaintenanceCli(
            ['list', '--database', databasePath, '--json'],
            capture.io,
            {},
            { now: NOW },
        )

        expect(code).toBe(USER_MAINTENANCE_EXIT_CODES.ok)
        expect(capture.errors).toEqual([])
        const parsed = JSON.parse(capture.logs.join('\n')) as {
            total: number
            users: Array<Record<string, unknown>>
        }
        expect(parsed.total).toBe(3)
        expect(parsed.users.map((user) => user.email)).toEqual([
            'alpha@example.com',
            'Beta@Example.com',
            'gamma@example.com',
        ])
        expect(parsed.users[0]).toEqual({
            id: 'u-1',
            email: 'alpha@example.com',
            name: 'Alpha User',
            emailVerified: false,
            disabled: false,
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-02T00:00:00.000Z',
            sessions: { active: 1, total: 2 },
        })
        expect(Object.keys(parsed.users[0]!).sort()).toEqual([
            'createdAt',
            'disabled',
            'email',
            'emailVerified',
            'id',
            'name',
            'sessions',
            'updatedAt',
        ])
        expect(parsed.users[1]).toMatchObject({
            id: 'u-2',
            email: 'Beta@Example.com',
            emailVerified: true,
            sessions: { active: 1, total: 1 },
        })
        expect(parsed.users[2]).toMatchObject({
            id: 'u-3',
            sessions: { active: 0, total: 0 },
        })
        for (const value of Object.values(SENSITIVE)) {
            expect(capture.allOutput()).not.toContain(value)
        }
        expect(fileState(databasePath)).toEqual(beforeState)
        expect(readdirSync(root).sort()).toEqual(beforeFiles)
    })

    it('show 支持按 ID 或邮箱（大小写不敏感）查询，未找到时不回显输入', async () => {
        const db = seedDatabase(databasePath)
        db.close()

        const byId = captureIo()
        expect(await runUserMaintenanceCli(
            ['show', '--user', 'u-1', '--database', databasePath, '--json'],
            byId.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(JSON.parse(byId.logs.join('\n'))).toEqual({
            user: {
                id: 'u-1',
                email: 'alpha@example.com',
                name: 'Alpha User',
                emailVerified: false,
                disabled: false,
                createdAt: '2026-12-01T00:00:00.000Z',
                updatedAt: '2026-12-02T00:00:00.000Z',
                sessions: { active: 1, total: 2 },
            },
        })

        const byEmail = captureIo()
        expect(await runUserMaintenanceCli(
            ['show', '--user', 'BETA@example.com', '--database', databasePath],
            byEmail.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(byEmail.logs.join('\n')).toContain('ID：u-2')
        expect(byEmail.logs.join('\n')).toContain('邮箱已验证：是')
        expect(byEmail.logs.join('\n')).toContain('会话：活跃 1 / 总计 1')

        const injection = `' OR 1=1 --`
        const missing = captureIo()
        expect(await runUserMaintenanceCli(
            ['show', '--user', injection, '--database', databasePath],
            missing.io,
            {},
            { now: NOW },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.notFound)
        expect(missing.logs).toEqual([])
        expect(missing.errors.join('\n')).toContain('未找到目标用户')
        expect(missing.allOutput()).not.toContain('1=1')

        for (const capture of [byId, byEmail]) {
            for (const value of Object.values(SENSITIVE)) {
                expect(capture.allOutput()).not.toContain(value)
            }
        }
    })

    it('disabled 列存在时读取真实值，缺失时保持 false', async () => {
        const db = seedDatabase(databasePath, { disabledColumn: true })
        db.prepare('UPDATE "user" SET "disabled" = 1 WHERE "id" = ?').run('u-2')
        db.close()

        const list = captureIo()
        expect(await runUserMaintenanceCli(
            ['list', '--database', databasePath, '--json'],
            list.io,
            {},
            { now: NOW },
        )).toBe(0)
        const parsed = JSON.parse(list.logs.join('\n')) as {
            users: Array<{ id: string, disabled: boolean }>
        }
        expect(parsed.users.find((user) => user.id === 'u-1')?.disabled).toBe(false)
        expect(parsed.users.find((user) => user.id === 'u-2')?.disabled).toBe(true)

        const show = captureIo()
        expect(await runUserMaintenanceCli(
            ['show', '--user', 'u-2', '--database', databasePath],
            show.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(show.logs.join('\n')).toContain('禁用状态：已禁用')
    })

    it('活跃会话按注入的 now 计算', async () => {
        const db = seedDatabase(databasePath)
        db.close()

        const early = captureIo()
        expect(await runUserMaintenanceCli(
            ['show', '--user', 'u-1', '--database', databasePath, '--json'],
            early.io,
            {},
            { now: new Date('2026-01-01T00:00:00.000Z') },
        )).toBe(0)
        expect(JSON.parse(early.logs.join('\n')).user.sessions).toEqual({ active: 2, total: 2 })

        const late = captureIo()
        expect(await runUserMaintenanceCli(
            ['list', '--database', databasePath, '--json'],
            late.io,
            {},
            { now: new Date('2027-02-02T00:00:00.000Z') },
        )).toBe(0)
        const parsed = JSON.parse(late.logs.join('\n')) as {
            users: Array<{ id: string, sessions: { active: number, total: number } }>
        }
        expect(parsed.users.find((user) => user.id === 'u-1')?.sessions).toEqual({ active: 0, total: 2 })
        expect(parsed.users.find((user) => user.id === 'u-2')?.sessions).toEqual({ active: 0, total: 1 })
    })

    it('空用户列表可正常返回，show 未找到返回退出码 3', async () => {
        const db = new Database(databasePath)
        db.exec(createSchemaSql())
        db.close()

        const list = captureIo()
        expect(await runUserMaintenanceCli(
            ['list', '--database', databasePath, '--json'],
            list.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(JSON.parse(list.logs.join('\n'))).toEqual({ users: [], total: 0 })

        const show = captureIo()
        expect(await runUserMaintenanceCli(
            ['show', '--user', 'missing@example.com', '--database', databasePath],
            show.io,
            {},
            { now: NOW },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.notFound)
        expect(show.errors.join('\n')).not.toContain('missing@example.com')
    })

    it('WAL / sidecar 数据库走临时快照只读打开，不改源库与 sidecar', async () => {
        const db = seedDatabase(databasePath, { wal: true })
        try {
            db.prepare('UPDATE "user" SET "name" = ? WHERE "id" = ?').run('Alpha WAL', 'u-1')
            expect(existsSync(`${databasePath}-wal`)).toBe(true)
            expect(existsSync(`${databasePath}-shm`)).toBe(true)
            const paths = [databasePath, `${databasePath}-wal`, `${databasePath}-shm`]
            const beforeStates = Object.fromEntries(paths.map((path) => [path, fileState(path)]))
            const beforeFiles = readdirSync(root).sort()
            const capture = captureIo()

            const code = await runUserMaintenanceCli(
                ['show', '--user', 'u-1', '--database', databasePath, '--json'],
                capture.io,
                {},
                { now: NOW },
            )

            expect(code).toBe(0)
            expect(JSON.parse(capture.logs.join('\n')).user.name).toBe('Alpha WAL')
            for (const path of paths) {
                expect(fileState(path)).toEqual(beforeStates[path])
            }
            expect(readdirSync(root).sort()).toEqual(beforeFiles)
        } finally {
            db.close()
        }
    })

    it('clean-close 的 WAL 数据库（无 sidecar）直接只读打开且不产生新文件', async () => {
        const db = seedDatabase(databasePath, { wal: true })
        db.close()
        expect(existsSync(`${databasePath}-wal`)).toBe(false)
        const beforeState = fileState(databasePath)
        const beforeFiles = readdirSync(root).sort()
        const capture = captureIo()

        const code = await runUserMaintenanceCli(
            ['show', '--user', 'u-1', '--database', databasePath, '--json'],
            capture.io,
            {},
            { now: NOW },
        )

        expect(code).toBe(0)
        expect(JSON.parse(capture.logs.join('\n')).user.id).toBe('u-1')
        expect(fileState(databasePath)).toEqual(beforeState)
        expect(readdirSync(root).sort()).toEqual(beforeFiles)
    })

    it('临时快照复制失败时返回数据源错误并清理临时目录', async () => {
        const db = seedDatabase(databasePath)
        db.close()
        mkdirSync(`${databasePath}-wal`)
        const fakeTmp = join(root, 'fake-tmp')
        mkdirSync(fakeTmp)
        const previousTmp = process.env.TMPDIR
        process.env.TMPDIR = fakeTmp
        try {
            const capture = captureIo()
            const code = await runUserMaintenanceCli(
                ['list', '--database', databasePath],
                capture.io,
                {},
                { now: NOW },
            )
            expect(code).toBe(USER_MAINTENANCE_EXIT_CODES.dataSource)
            expect(capture.errors.join('\n')).toContain('无法以只读方式打开数据库')
            expect(capture.errors.join('\n')).not.toContain(databasePath)
            expect(readdirSync(fakeTmp)).toEqual([])
        } finally {
            if (previousTmp === undefined) {
                delete process.env.TMPDIR
            } else {
                process.env.TMPDIR = previousTmp
            }
        }
    })

    it('文本输出清洗控制字符 / ANSI，JSON 仍保持安全转义', async () => {
        const db = seedDatabase(databasePath)
        db.prepare('UPDATE "user" SET "name" = ? WHERE "id" = ?').run('Evil\u001b[31m\nName', 'u-1')
        db.close()

        const text = captureIo()
        expect(await runUserMaintenanceCli(
            ['show', '--user', 'u-1', '--database', databasePath],
            text.io,
            {},
            { now: NOW },
        )).toBe(0)
        const detail = text.logs.join('\n')
        expect(detail).not.toContain('\u001b')
        expect(detail.split('\n')).toHaveLength(8)

        const list = captureIo()
        expect(await runUserMaintenanceCli(
            ['list', '--database', databasePath],
            list.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(list.logs.join('\n')).not.toContain('\u001b')
        expect(list.logs).toHaveLength(4)

        const json = captureIo()
        expect(await runUserMaintenanceCli(
            ['show', '--user', 'u-1', '--database', databasePath, '--json'],
            json.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(json.logs.join('\n')).not.toContain('\u001b')
        expect(JSON.parse(json.logs.join('\n')).user.name).toBe('Evil\u001b[31m\nName')
    })

    it('邮箱查询支持 Unicode 大小写，多个仅大小写不同匹配时 fail-closed', async () => {
        const unicodePath = join(root, 'unicode.sqlite')
        const db = new Database(unicodePath)
        db.exec(createSchemaSql())
        const insertUser = db.prepare(
            `INSERT INTO "user" ("id", "name", "email", "emailVerified", "image", "createdAt", "updatedAt")
             VALUES (?, ?, ?, 0, NULL, ?, ?)`,
        )
        const nowText = '2026-12-01T00:00:00.000Z'
        insertUser.run('u-umlaut', 'Umlaut', 'Ä@example.com', nowText, nowText)
        insertUser.run('u-dup-a', 'Dup A', 'dup@example.com', nowText, nowText)
        insertUser.run('u-dup-b', 'Dup B', 'DUP@example.com', nowText, nowText)
        db.close()

        const unicode = captureIo()
        expect(await runUserMaintenanceCli(
            ['show', '--user', 'ä@example.com', '--database', unicodePath, '--json'],
            unicode.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(JSON.parse(unicode.logs.join('\n')).user.id).toBe('u-umlaut')

        const exact = captureIo()
        expect(await runUserMaintenanceCli(
            ['show', '--user', 'dup@example.com', '--database', unicodePath, '--json'],
            exact.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(JSON.parse(exact.logs.join('\n')).user.id).toBe('u-dup-a')

        const ambiguous = captureIo()
        expect(await runUserMaintenanceCli(
            ['show', '--user', 'Dup@example.com', '--database', unicodePath],
            ambiguous.io,
            {},
            { now: NOW },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.dataSource)
        expect(ambiguous.errors.join('\n')).toContain('存在多个仅大小写不同的邮箱匹配，请使用用户 ID')
        expect(ambiguous.allOutput()).not.toContain('Dup@example.com')
    })
})

describe('维护者 CLI 错误与确认契约', () => {
    it('数据库缺失 / :memory: / 损坏 / 缺表缺列 fail-closed 并返回数据源退出码', async () => {
        const missing = captureIo()
        expect(await runUserMaintenanceCli(
            ['list', '--database', join(root, 'missing.sqlite')],
            missing.io,
            {},
        )).toBe(USER_MAINTENANCE_EXIT_CODES.dataSource)
        expect(missing.errors.join('\n')).toContain('数据库文件不存在')

        const memory = captureIo()
        expect(await runUserMaintenanceCli(
            ['list', '--database', 'sqlite://:memory:'],
            memory.io,
            {},
        )).toBe(USER_MAINTENANCE_EXIT_CODES.dataSource)
        expect(memory.errors.join('\n')).toContain('不支持 :memory:')

        const bareMemory = captureIo()
        expect(await runUserMaintenanceCli(
            ['list', '--database', ':memory:'],
            bareMemory.io,
            {},
        )).toBe(USER_MAINTENANCE_EXIT_CODES.dataSource)
        expect(bareMemory.errors.join('\n')).toContain('不支持 :memory:')

        const corruptPath = join(root, 'corrupt.sqlite')
        writeFileSync(corruptPath, 'not a sqlite database')
        const corrupt = captureIo()
        expect(await runUserMaintenanceCli(
            ['list', '--database', corruptPath],
            corrupt.io,
            {},
        )).toBe(USER_MAINTENANCE_EXIT_CODES.dataSource)
        expect(corrupt.errors.join('\n')).toContain('用户盘点失败')

        const noSessionPath = join(root, 'no-session.sqlite')
        const noSession = new Database(noSessionPath)
        noSession.exec(`CREATE TABLE "user" (${USER_COLUMNS})`)
        noSession.close()
        const missingSession = captureIo()
        expect(await runUserMaintenanceCli(
            ['list', '--database', noSessionPath],
            missingSession.io,
            {},
        )).toBe(USER_MAINTENANCE_EXIT_CODES.dataSource)
        expect(missingSession.errors.join('\n')).toContain('缺少必要的 better-auth 表或列')

        const noColumnPath = join(root, 'no-column.sqlite')
        const noColumn = new Database(noColumnPath)
        noColumn.exec(createSchemaSql({ missingUserColumn: true }))
        noColumn.close()
        const missingColumn = captureIo()
        expect(await runUserMaintenanceCli(
            ['list', '--database', noColumnPath],
            missingColumn.io,
            {},
        )).toBe(USER_MAINTENANCE_EXIT_CODES.dataSource)
        expect(missingColumn.errors.join('\n')).toContain('缺少必要的 better-auth 表或列')
    })

    it('参数校验与只读命令拒绝变更参数', async () => {
        const db = seedDatabase(databasePath)
        db.close()

        const help = captureIo()
        expect(await runUserMaintenanceCli(['--help'], help.io)).toBe(0)
        expect(help.logs.join('\n')).toContain('退出码：')
        expect(help.logs.join('\n')).toContain('安全边界：')

        const noArgs = captureIo()
        expect(await runUserMaintenanceCli([], noArgs.io)).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(noArgs.errors.join('\n')).toContain('需要子命令')

        const unknown = captureIo()
        expect(await runUserMaintenanceCli(['drop'], unknown.io)).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(unknown.errors.join('\n')).toContain('只支持子命令')

        const showWithoutUser = captureIo()
        expect(await runUserMaintenanceCli(['show', '--database', databasePath], showWithoutUser.io))
            .toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(showWithoutUser.errors.join('\n')).toContain('show 需要 --user')

        const listWithUser = captureIo()
        expect(await runUserMaintenanceCli(['list', '--user', 'u-1', '--database', databasePath], listWithUser.io))
            .toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(listWithUser.errors.join('\n')).toContain('list 不接受 --user')

        const emptyDatabase = captureIo()
        expect(await runUserMaintenanceCli(['list', '--database', ''], emptyDatabase.io))
            .toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(emptyDatabase.errors.join('\n')).toContain('--database 不能为空')

        for (const args of [
            ['list', '--apply', '--database', databasePath],
            ['show', '--user', 'u-1', '--apply', '--confirm', 'u-1', '--database', databasePath],
            ['show', '--user', 'u-1', '--confirm', 'u-1', '--database', databasePath],
        ]) {
            const capture = captureIo()
            expect(await runUserMaintenanceCli(args, capture.io, {}, { now: NOW }))
                .toBe(USER_MAINTENANCE_EXIT_CODES.usage)
            expect(capture.errors.join('\n')).toContain('只读盘点命令不支持 --apply / --confirm')
        }

        const dryRun = captureIo()
        expect(await runUserMaintenanceCli(
            ['list', '--dry-run', '--json', '--database', databasePath],
            dryRun.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(JSON.parse(dryRun.logs.join('\n')).total).toBe(3)
    })

    it('通用确认契约：默认 dry-run，写入需显式 --apply 且 --confirm 匹配目标', () => {
        const target = { targetId: 'u-1', targetEmail: 'Alpha@Example.com' }
        expect(resolveMutationConfirmation(target)).toEqual({ mode: 'dry-run' })
        expect(resolveMutationConfirmation({ ...target, dryRun: true })).toEqual({ mode: 'dry-run' })
        expect(resolveMutationConfirmation({ ...target, apply: true, confirm: 'u-1' }))
            .toEqual({ mode: 'apply', confirmedBy: 'id' })
        expect(resolveMutationConfirmation({ ...target, apply: true, confirm: ' alpha@example.com ' }))
            .toEqual({ mode: 'apply', confirmedBy: 'email' })

        expect(() => resolveMutationConfirmation({ ...target, apply: true }))
            .toThrow(/需要显式 --apply 与 --confirm/)
        expect(() => resolveMutationConfirmation({ ...target, apply: true, confirm: '   ' }))
            .toThrow(/需要显式 --apply 与 --confirm/)
        expect(() => resolveMutationConfirmation({ ...target, apply: true, confirm: 'wrong-target' }))
            .toThrow(/必须与目标用户 ID 或邮箱一致/)
        expect(() => resolveMutationConfirmation({ ...target, apply: true, confirm: 'wrong-target' }))
            .not.toThrow(/wrong-target/)
        expect(() => resolveMutationConfirmation({ ...target, apply: true, dryRun: true, confirm: 'u-1' }))
            .toThrow(/不能同时使用/)
        expect(() => resolveMutationConfirmation({ ...target, confirm: 'u-1' }))
            .toThrow(/仅能配合 --apply/)
    })
})

describe('维护者 CLI 禁用 / 启用与撤销会话', () => {
    it('disable 默认 dry-run 不写库并预览影响，--apply + 匹配确认才禁用并撤销会话', async () => {
        const db = seedDatabase(databasePath, { disabledColumn: true })
        db.close()
        const beforeCounts = tableCounts(databasePath)
        const beforeState = fileState(databasePath)

        const dryRun = captureIo()
        expect(await runUserMaintenanceCli(
            ['disable', '--user', 'alpha@example.com', '--database', databasePath, '--json'],
            dryRun.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(dryRun.errors).toEqual([])
        expect(JSON.parse(dryRun.logs.join('\n'))).toEqual({
            mutation: {
                action: 'disable',
                applied: false,
                target: { id: 'u-1', email: 'alpha@example.com', name: 'Alpha User' },
                before: { disabled: false, sessions: { active: 1, total: 2 } },
                after: { disabled: true, sessions: { active: 0, total: 0 } },
                changed: true,
                sessionsToRevoke: 2,
                sessionsRevoked: 0,
            },
        })
        expect(fileState(databasePath)).toEqual(beforeState)
        expect(tableCounts(databasePath)).toEqual(beforeCounts)

        const missingConfirm = captureIo()
        expect(await runUserMaintenanceCli(
            ['disable', '--user', 'alpha@example.com', '--apply', '--database', databasePath],
            missingConfirm.io,
            {},
            { now: NOW },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(missingConfirm.errors.join('\n')).toContain('需要显式 --apply 与 --confirm')
        expect(tableCounts(databasePath)).toEqual(beforeCounts)

        const wrongConfirm = captureIo()
        expect(await runUserMaintenanceCli(
            ['disable', '--user', 'alpha@example.com', '--apply', '--confirm', 'wrong-target', '--database', databasePath],
            wrongConfirm.io,
            {},
            { now: NOW },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(wrongConfirm.errors.join('\n')).toContain('必须与目标用户 ID 或邮箱一致')
        expect(wrongConfirm.errors.join('\n')).not.toContain('wrong-target')
        expect(tableCounts(databasePath)).toEqual(beforeCounts)

        const conflict = captureIo()
        expect(await runUserMaintenanceCli(
            ['disable', '--user', 'u-1', '--apply', '--dry-run', '--confirm', 'u-1', '--database', databasePath],
            conflict.io,
            {},
            { now: NOW },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(conflict.errors.join('\n')).toContain('不能同时使用')
        expect(tableCounts(databasePath)).toEqual(beforeCounts)

        const applied = captureIo()
        expect(await runUserMaintenanceCli(
            ['disable', '--user', 'alpha@example.com', '--apply', '--confirm', 'ALPHA@EXAMPLE.COM', '--database', databasePath, '--json'],
            applied.io,
            {},
            { now: NOW },
        )).toBe(0)
        const appliedBody = JSON.parse(applied.logs.join('\n')).mutation
        expect(appliedBody).toMatchObject({
            action: 'disable',
            applied: true,
            before: { disabled: false, sessions: { active: 1, total: 2 } },
            after: { disabled: true, sessions: { active: 0, total: 0 } },
            changed: true,
            sessionsToRevoke: 2,
            sessionsRevoked: 2,
            confirmedBy: 'email',
        })
        expect(readUserRows(databasePath)).toEqual([
            { id: 'u-1', disabled: 1 },
            { id: 'u-2', disabled: 0 },
            { id: 'u-3', disabled: 0 },
        ])
        expect(readSessionOwners(databasePath)).toEqual(['u-2'])
        const afterCounts = tableCounts(databasePath)
        expect(afterCounts).toEqual({ ...beforeCounts, session: 1 })
        expect(afterCounts.tasks).toBe(1)
        expect(afterCounts.attachments).toBe(1)
        for (const value of Object.values(SENSITIVE)) {
            expect(applied.allOutput()).not.toContain(value)
        }

        const repeat = captureIo()
        expect(await runUserMaintenanceCli(
            ['disable', '--user', 'u-1', '--apply', '--confirm', 'u-1', '--database', databasePath, '--json'],
            repeat.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(JSON.parse(repeat.logs.join('\n')).mutation).toMatchObject({
            applied: true,
            changed: false,
            sessionsToRevoke: 0,
            sessionsRevoked: 0,
            before: { disabled: true, sessions: { active: 0, total: 0 } },
            after: { disabled: true, sessions: { active: 0, total: 0 } },
        })
        expect(tableCounts(databasePath)).toEqual(afterCounts)
    })

    it('enable 清掉禁用账号残留旧会话并允许恢复；对已启用账号保持幂等不踢在线会话', async () => {
        const db = seedDatabase(databasePath, { disabledColumn: true })
        db.prepare('UPDATE "user" SET "disabled" = 1 WHERE "id" = ?').run('u-2')
        db.close()
        const beforeCounts = tableCounts(databasePath)
        const beforeState = fileState(databasePath)

        const dryRun = captureIo()
        expect(await runUserMaintenanceCli(
            ['enable', '--user', 'u-2', '--database', databasePath, '--json'],
            dryRun.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(JSON.parse(dryRun.logs.join('\n')).mutation).toMatchObject({
            action: 'enable',
            applied: false,
            before: { disabled: true, sessions: { active: 1, total: 1 } },
            after: { disabled: false, sessions: { active: 0, total: 0 } },
            changed: true,
            sessionsToRevoke: 1,
            sessionsRevoked: 0,
        })
        expect(fileState(databasePath)).toEqual(beforeState)

        const applied = captureIo()
        expect(await runUserMaintenanceCli(
            ['enable', '--user', 'u-2', '--apply', '--confirm', 'u-2', '--database', databasePath, '--json'],
            applied.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(JSON.parse(applied.logs.join('\n')).mutation).toMatchObject({
            applied: true,
            changed: true,
            sessionsToRevoke: 1,
            sessionsRevoked: 1,
            confirmedBy: 'id',
            after: { disabled: false, sessions: { active: 0, total: 0 } },
        })
        expect(readUserRows(databasePath).find((row) => row.id === 'u-2')?.disabled).toBe(0)
        expect(readSessionOwners(databasePath)).toEqual(['u-1', 'u-1'])
        expect(tableCounts(databasePath)).toEqual({ ...beforeCounts, session: 2 })

        const noop = captureIo()
        expect(await runUserMaintenanceCli(
            ['enable', '--user', 'u-1', '--apply', '--confirm', 'u-1', '--database', databasePath, '--json'],
            noop.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(JSON.parse(noop.logs.join('\n')).mutation).toMatchObject({
            applied: true,
            changed: false,
            sessionsToRevoke: 0,
            sessionsRevoked: 0,
            before: { disabled: false, sessions: { active: 1, total: 2 } },
            after: { disabled: false, sessions: { active: 1, total: 2 } },
        })
        expect(readSessionOwners(databasePath)).toEqual(['u-1', 'u-1'])
    })

    it('revoke-sessions 只撤销目标用户全部会话，不触碰其他用户与任务 / 附件数据', async () => {
        const db = seedDatabase(databasePath, { disabledColumn: true })
        db.close()
        const beforeCounts = tableCounts(databasePath)

        const dryRun = captureIo()
        expect(await runUserMaintenanceCli(
            ['revoke-sessions', '--user', 'alpha@example.com', '--database', databasePath, '--json'],
            dryRun.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(JSON.parse(dryRun.logs.join('\n')).mutation).toMatchObject({
            action: 'revoke-sessions',
            applied: false,
            changed: true,
            sessionsToRevoke: 2,
            sessionsRevoked: 0,
            before: { disabled: false, sessions: { active: 1, total: 2 } },
            after: { disabled: false, sessions: { active: 0, total: 0 } },
        })
        expect(tableCounts(databasePath)).toEqual(beforeCounts)

        const applied = captureIo()
        expect(await runUserMaintenanceCli(
            ['revoke-sessions', '--user', 'alpha@example.com', '--apply', '--confirm', 'u-1', '--database', databasePath, '--json'],
            applied.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(JSON.parse(applied.logs.join('\n')).mutation).toMatchObject({
            applied: true,
            changed: true,
            sessionsToRevoke: 2,
            sessionsRevoked: 2,
            confirmedBy: 'id',
            after: { disabled: false, sessions: { active: 0, total: 0 } },
        })
        expect(readUserRows(databasePath).map((row) => row.disabled)).toEqual([0, 0, 0])
        expect(readSessionOwners(databasePath)).toEqual(['u-2'])
        expect(tableCounts(databasePath)).toEqual({ ...beforeCounts, session: 1 })

        const repeat = captureIo()
        expect(await runUserMaintenanceCli(
            ['revoke-sessions', '--user', 'u-1', '--apply', '--confirm', 'u-1', '--database', databasePath, '--json'],
            repeat.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(JSON.parse(repeat.logs.join('\n')).mutation).toMatchObject({
            applied: true,
            changed: false,
            sessionsToRevoke: 0,
            sessionsRevoked: 0,
        })
    })

    it('目标不存在、缺 disabled 列与事务失败 fail-closed 且不产生半成品', async () => {
        const db = seedDatabase(databasePath, { disabledColumn: true })
        db.close()
        const beforeCounts = tableCounts(databasePath)

        const missing = captureIo()
        expect(await runUserMaintenanceCli(
            ['disable', '--user', 'missing@example.com', '--database', databasePath],
            missing.io,
            {},
            { now: NOW },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.notFound)
        expect(missing.errors.join('\n')).toContain('未找到目标用户')
        expect(missing.allOutput()).not.toContain('missing@example.com')
        expect(tableCounts(databasePath)).toEqual(beforeCounts)

        const missingUserFlag = captureIo()
        expect(await runUserMaintenanceCli(
            ['disable', '--database', databasePath],
            missingUserFlag.io,
            {},
            { now: NOW },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(missingUserFlag.errors.join('\n')).toContain('disable 需要 --user')

        // 旧库缺少 disabled 列：dry-run 即 fail-closed，避免误判并提示先迁移。
        const oldPath = join(root, 'old.sqlite')
        const oldDb = seedDatabase(oldPath)
        oldDb.close()
        const oldState = fileState(oldPath)
        const oldCounts = tableCounts(oldPath)
        const old = captureIo()
        expect(await runUserMaintenanceCli(
            ['disable', '--user', 'u-1', '--database', oldPath],
            old.io,
            {},
            { now: NOW },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.dataSource)
        expect(old.errors.join('\n')).toContain('数据库缺少 disabled 列')
        expect(fileState(oldPath)).toEqual(oldState)
        expect(tableCounts(oldPath)).toEqual(oldCounts)

        const triggerDb = new Database(databasePath)
        triggerDb.exec(`CREATE TRIGGER fail_session_delete BEFORE DELETE ON "session"
            BEGIN SELECT RAISE(ABORT, 'synthetic delete failure'); END;`)
        triggerDb.close()
        const rollback = captureIo()
        expect(await runUserMaintenanceCli(
            ['disable', '--user', 'u-1', '--apply', '--confirm', 'u-1', '--database', databasePath],
            rollback.io,
            {},
            { now: NOW },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.dataSource)
        expect(rollback.errors.join('\n')).toContain('用户维护失败')
        expect(readUserRows(databasePath).find((row) => row.id === 'u-1')?.disabled).toBe(0)
        expect(readSessionOwners(databasePath)).toEqual(['u-1', 'u-1', 'u-2'])
        for (const value of Object.values(SENSITIVE)) {
            expect(rollback.allOutput()).not.toContain(value)
        }
    })

    it('变更命令帮助与只读拒绝保持兼容', async () => {
        const help = captureIo()
        expect(await runUserMaintenanceCli(['--help'], help.io)).toBe(0)
        expect(help.logs.join('\n')).toContain('user:disable')
        expect(help.logs.join('\n')).toContain('user:enable')
        expect(help.logs.join('\n')).toContain('user:revoke-sessions')
        expect(help.logs.join('\n')).toContain('默认 dry-run')

        const capture = captureIo()
        expect(await runUserMaintenanceCli(['list', '--apply', '--database', databasePath], capture.io))
            .toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(capture.errors.join('\n')).toContain('只读盘点命令不支持 --apply / --confirm')
    })

    it('reset-password 默认 dry-run 不写库；缺 --password-stdin / 确认 / 短密码拒绝且不读密码', async () => {
        const db = seedDatabase(databasePath, { disabledColumn: true })
        db.close()
        const beforeCounts = tableCounts(databasePath)
        const beforeState = fileState(databasePath)
        const beforePasswords = readCredentialPasswords(databasePath)

        const dryRun = captureIo()
        expect(await runUserMaintenanceCli(
            ['reset-password', '--user', 'alpha@example.com', '--database', databasePath, '--json'],
            dryRun.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(JSON.parse(dryRun.logs.join('\n'))).toEqual({
            mutation: {
                action: 'reset-password',
                applied: false,
                target: { id: 'u-1', email: 'alpha@example.com', name: 'Alpha User' },
                before: { disabled: false, sessions: { active: 1, total: 2 } },
                after: { disabled: false, sessions: { active: 0, total: 0 } },
                changed: true,
                sessionsToRevoke: 2,
                sessionsRevoked: 0,
            },
        })
        expect(fileState(databasePath)).toEqual(beforeState)
        expect(tableCounts(databasePath)).toEqual(beforeCounts)

        const noPasswordFlag = captureIo()
        expect(await runUserMaintenanceCli(
            ['reset-password', '--user', 'u-1', '--apply', '--confirm', 'u-1', '--database', databasePath],
            noPasswordFlag.io,
            {},
            { now: NOW },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(noPasswordFlag.errors.join('\n')).toContain('需要 --password-stdin')

        const dryRunWithStdinFlag = captureIo()
        expect(await runUserMaintenanceCli(
            ['reset-password', '--user', 'u-1', '--password-stdin', '--database', databasePath],
            dryRunWithStdinFlag.io,
            {},
            { now: NOW },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(dryRunWithStdinFlag.errors.join('\n')).toContain('仅用于 reset-password --apply')

        const noConfirm = captureIo()
        expect(await runUserMaintenanceCli(
            ['reset-password', '--user', 'u-1', '--password-stdin', '--apply', '--database', databasePath],
            noConfirm.io,
            {},
            {
                now: NOW,
                readStdin: async () => {
                    throw new Error('不应读取密码')
                },
            },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(noConfirm.errors.join('\n')).toContain('需要显式 --apply 与 --confirm')
        expect(noConfirm.errors.join('\n')).not.toContain('不应读取密码')

        const wrongConfirm = captureIo()
        expect(await runUserMaintenanceCli(
            ['reset-password', '--user', 'u-1', '--password-stdin', '--apply', '--confirm', 'wrong-target', '--database', databasePath],
            wrongConfirm.io,
            {},
            { now: NOW, readStdin: async () => 'New-Password-1234' },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(wrongConfirm.errors.join('\n')).toContain('必须与目标用户 ID 或邮箱一致')
        expect(wrongConfirm.errors.join('\n')).not.toContain('wrong-target')

        const shortPassword = 'short'
        const weak = captureIo()
        expect(await runUserMaintenanceCli(
            ['reset-password', '--user', 'u-1', '--password-stdin', '--apply', '--confirm', 'u-1', '--database', databasePath],
            weak.io,
            {},
            { now: NOW, readStdin: async () => shortPassword },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(weak.errors.join('\n')).toContain('新密码长度需要为')
        expect(weak.allOutput()).not.toContain(shortPassword)

        const wrongCommand = captureIo()
        expect(await runUserMaintenanceCli(
            ['disable', '--user', 'u-1', '--password-stdin', '--database', databasePath],
            wrongCommand.io,
            {},
            { now: NOW },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(wrongCommand.errors.join('\n')).toContain('--password-stdin 仅支持 reset-password')

        expect(tableCounts(databasePath)).toEqual(beforeCounts)
        expect(readCredentialPasswords(databasePath)).toEqual(beforePasswords)
    })

    it('reset-password 更新密码哈希并撤销会话；无凭据账户时新建；重复重置可用新密码', async () => {
        const db = seedDatabase(databasePath, { disabledColumn: true })
        db.close()
        const beforeCounts = tableCounts(databasePath)
        const newPassword = 'New-Password-1234'
        const secondPassword = 'Second-Password-5678'

        const applied = captureIo()
        expect(await runUserMaintenanceCli(
            ['reset-password', '--user', 'alpha@example.com', '--password-stdin', '--apply', '--confirm', 'ALPHA@EXAMPLE.COM', '--database', databasePath, '--json'],
            applied.io,
            {},
            { now: NOW, readStdin: async () => `${newPassword}\n` },
        )).toBe(0)
        const body = JSON.parse(applied.logs.join('\n')).mutation
        expect(body).toMatchObject({
            action: 'reset-password',
            applied: true,
            before: { disabled: false, sessions: { active: 1, total: 2 } },
            after: { disabled: false, sessions: { active: 0, total: 0 } },
            changed: true,
            sessionsToRevoke: 2,
            sessionsRevoked: 2,
            confirmedBy: 'email',
            credentialAccount: 'updated',
        })
        expect(readSessionOwners(databasePath)).toEqual(['u-2'])
        const passwords = readCredentialPasswords(databasePath)
        expect(passwords).toHaveLength(1)
        expect(passwords[0]!.userId).toBe('u-1')
        expect(passwords[0]!.password).not.toBe(SENSITIVE.passwordHash)
        expect(await verifyPassword({ hash: passwords[0]!.password, password: newPassword })).toBe(true)
        expect(await verifyPassword({ hash: passwords[0]!.password, password: 'password-1234' })).toBe(false)
        const afterCounts = tableCounts(databasePath)
        expect(afterCounts).toEqual({ ...beforeCounts, session: 1 })
        expect(afterCounts.tasks).toBe(1)
        expect(afterCounts.attachments).toBe(1)
        expect(applied.allOutput()).not.toContain(newPassword)
        for (const value of Object.values(SENSITIVE)) {
            expect(applied.allOutput()).not.toContain(value)
        }

        const repeated = captureIo()
        expect(await runUserMaintenanceCli(
            ['reset-password', '--user', 'u-1', '--password-stdin', '--apply', '--confirm', 'u-1', '--database', databasePath, '--json'],
            repeated.io,
            {},
            { now: NOW, readStdin: async () => secondPassword },
        )).toBe(0)
        expect(JSON.parse(repeated.logs.join('\n')).mutation).toMatchObject({
            applied: true,
            changed: true,
            sessionsToRevoke: 0,
            sessionsRevoked: 0,
            credentialAccount: 'updated',
        })
        const updated = readCredentialPasswords(databasePath)[0]!.password
        expect(await verifyPassword({ hash: updated, password: secondPassword })).toBe(true)
        expect(await verifyPassword({ hash: updated, password: newPassword })).toBe(false)

        const createdPassword = 'Created-Password-9'
        const created = captureIo()
        expect(await runUserMaintenanceCli(
            ['reset-password', '--user', 'gamma@example.com', '--password-stdin', '--apply', '--confirm', 'u-3', '--database', databasePath, '--json'],
            created.io,
            {},
            { now: NOW, readStdin: async () => createdPassword },
        )).toBe(0)
        expect(JSON.parse(created.logs.join('\n')).mutation).toMatchObject({
            applied: true,
            credentialAccount: 'created',
            confirmedBy: 'id',
        })
        const accounts = readCredentialPasswords(databasePath)
        expect(accounts.map((row) => row.userId)).toEqual(['u-1', 'u-3'])
        const createdHash = accounts.find((row) => row.userId === 'u-3')!.password
        expect(await verifyPassword({ hash: createdHash, password: createdPassword })).toBe(true)
        expect(tableCounts(databasePath).tasks).toBe(1)
        expect(tableCounts(databasePath).attachments).toBe(1)
        expect(created.allOutput()).not.toContain(createdPassword)
    }, 20_000)

    it('reset-password 目标不存在 / 事务失败回滚 / 匿名化与物理清理缺少备份拒绝', async () => {
        const db = seedDatabase(databasePath, { disabledColumn: true })
        db.close()
        const beforeCounts = tableCounts(databasePath)
        const beforePasswords = readCredentialPasswords(databasePath)
        const beforeUsers = readUserRows(databasePath)

        const missing = captureIo()
        expect(await runUserMaintenanceCli(
            ['reset-password', '--user', 'missing@example.com', '--password-stdin', '--apply', '--confirm', 'missing@example.com', '--database', databasePath],
            missing.io,
            {},
            {
                now: NOW,
                readStdin: async () => {
                    throw new Error('不应读取密码')
                },
            },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.notFound)
        expect(missing.errors.join('\n')).toContain('未找到目标用户')
        expect(missing.allOutput()).not.toContain('missing@example.com')

        for (const flag of ['--purge', '--anonymize']) {
            const rejected = captureIo()
            expect(await runUserMaintenanceCli(
                ['delete', '--user', 'u-1', '--apply', '--confirm', 'u-1', flag, '--database', databasePath],
                rejected.io,
                {},
                { now: NOW },
            )).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
            expect(rejected.errors.join('\n')).toContain(flag === '--purge' ? '未授权' : '--backup')
            expect(tableCounts(databasePath)).toEqual(beforeCounts)
            expect(readUserRows(databasePath)).toEqual(beforeUsers)
        }

        const triggerDb = new Database(databasePath)
        triggerDb.exec(`CREATE TRIGGER fail_reset_delete BEFORE DELETE ON "session"
            BEGIN SELECT RAISE(ABORT, 'synthetic delete failure'); END;`)
        triggerDb.close()
        const rollbackPassword = 'Rollback-Password-123'
        const rollback = captureIo()
        expect(await runUserMaintenanceCli(
            ['reset-password', '--user', 'u-1', '--password-stdin', '--apply', '--confirm', 'u-1', '--database', databasePath],
            rollback.io,
            {},
            { now: NOW, readStdin: async () => rollbackPassword },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.dataSource)
        expect(rollback.errors.join('\n')).toContain('用户维护失败')
        expect(readCredentialPasswords(databasePath)).toEqual(beforePasswords)
        expect(readSessionOwners(databasePath)).toEqual(['u-1', 'u-1', 'u-2'])
        expect(readUserRows(databasePath).find((row) => row.id === 'u-1')?.disabled).toBe(0)
        expect(rollback.allOutput()).not.toContain(rollbackPassword)
        for (const value of Object.values(SENSITIVE)) {
            expect(rollback.allOutput()).not.toContain(value)
        }
    }, 20_000)

    it('reset-password 拒绝重复 credential account 与缺少 account 表的旧库', async () => {
        const db = seedDatabase(databasePath, { disabledColumn: true })
        db.prepare(
            `INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
        ).run('account-dup', 'u-1', 'credential', 'u-1', 'duplicate-hash', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z')
        db.close()
        const beforePasswords = readCredentialPasswords(databasePath)
        const beforeCounts = tableCounts(databasePath)
        const duplicate = captureIo()
        expect(await runUserMaintenanceCli(
            ['reset-password', '--user', 'u-1', '--password-stdin', '--apply', '--confirm', 'u-1', '--database', databasePath],
            duplicate.io,
            {},
            { now: NOW, readStdin: async () => 'Duplicate-Password-123' },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.dataSource)
        expect(duplicate.errors.join('\n')).toContain('多个 credential 账户')
        expect(readCredentialPasswords(databasePath)).toEqual(beforePasswords)
        expect(tableCounts(databasePath)).toEqual(beforeCounts)

        const noAccountPath = join(root, 'no-account.sqlite')
        const noAccountDb = seedDatabase(noAccountPath, { disabledColumn: true })
        noAccountDb.exec('DROP TABLE "account"')
        noAccountDb.close()
        const noAccount = captureIo()
        expect(await runUserMaintenanceCli(
            ['reset-password', '--user', 'u-1', '--database', noAccountPath],
            noAccount.io,
            {},
            { now: NOW },
        )).toBe(USER_MAINTENANCE_EXIT_CODES.dataSource)
        expect(noAccount.errors.join('\n')).toContain('缺少必要的 better-auth account 表或列')
    }, 20_000)

    it('delete 为软删除：禁用并撤销会话但保留用户 / 任务 / 附件数据，可经 enable 恢复', async () => {
        const db = seedDatabase(databasePath, { disabledColumn: true })
        db.close()
        const beforeCounts = tableCounts(databasePath)
        const beforeState = fileState(databasePath)

        const dryRun = captureIo()
        expect(await runUserMaintenanceCli(
            ['delete', '--user', 'u-1', '--database', databasePath, '--json'],
            dryRun.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(JSON.parse(dryRun.logs.join('\n')).mutation).toMatchObject({
            action: 'delete',
            applied: false,
            before: { disabled: false, sessions: { active: 1, total: 2 } },
            after: { disabled: true, sessions: { active: 0, total: 0 } },
            changed: true,
            sessionsToRevoke: 2,
            sessionsRevoked: 0,
        })
        expect(fileState(databasePath)).toEqual(beforeState)

        const applied = captureIo()
        expect(await runUserMaintenanceCli(
            ['delete', '--user', 'u-1', '--apply', '--confirm', 'u-1', '--database', databasePath, '--json'],
            applied.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(JSON.parse(applied.logs.join('\n')).mutation).toMatchObject({
            applied: true,
            action: 'delete',
            changed: true,
            sessionsRevoked: 2,
            after: { disabled: true, sessions: { active: 0, total: 0 } },
        })
        expect(readUserRows(databasePath).map((row) => row.id)).toEqual(['u-1', 'u-2', 'u-3'])
        expect(readUserRows(databasePath).find((row) => row.id === 'u-1')?.disabled).toBe(1)
        expect(readSessionOwners(databasePath)).toEqual(['u-2'])
        const afterCounts = tableCounts(databasePath)
        expect(afterCounts).toEqual({ ...beforeCounts, session: 1 })
        expect(afterCounts.user).toBe(3)
        expect(afterCounts.tasks).toBe(1)
        expect(afterCounts.attachments).toBe(1)

        const restore = captureIo()
        expect(await runUserMaintenanceCli(
            ['enable', '--user', 'u-1', '--apply', '--confirm', 'u-1', '--database', databasePath],
            restore.io,
            {},
            { now: NOW },
        )).toBe(0)
        expect(readUserRows(databasePath).find((row) => row.id === 'u-1')?.disabled).toBe(0)
        expect(tableCounts(databasePath).tasks).toBe(1)
        expect(tableCounts(databasePath).attachments).toBe(1)
    })
})
