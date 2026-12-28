import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { USER_MAINTENANCE_EXIT_CODES } from '../../../server/services/users/maintenance'
import { runUserMaintenanceCli, type UserMaintenanceCliOptions } from '../../../scripts/user-maintenance'

const NOW = new Date('2026-12-29T12:00:00.000Z')
const OWNER_ID = '01900000-0000-7000-8000-000000000001'
const OTHER_ID = '01900000-0000-7000-8000-000000000002'
const OWNER_EMAIL = 'owner@example.com'
const OTHER_EMAIL = 'other@example.com'
const ATTACHMENT_KEY = '01900000-0000-7000-8000-0000000000a1.png'
const BACKGROUND_KEY = '01900000-0000-7000-8000-0000000000b1.png'

function createSchema(db: Database.Database): void {
    db.exec(`
        CREATE TABLE "user" ("id" text PRIMARY KEY NOT NULL, "name" text NOT NULL, "email" text NOT NULL UNIQUE, "emailVerified" integer NOT NULL DEFAULT 0, "image" text, "disabled" integer NOT NULL DEFAULT 0, "createdAt" text NOT NULL, "updatedAt" text NOT NULL);
        CREATE TABLE "session" ("id" text PRIMARY KEY NOT NULL, "userId" text NOT NULL, "expiresAt" text NOT NULL);
        CREATE TABLE "account" ("id" text PRIMARY KEY NOT NULL, "accountId" text NOT NULL, "providerId" text NOT NULL, "userId" text NOT NULL, "password" text, "createdAt" text NOT NULL, "updatedAt" text NOT NULL);
        CREATE TABLE "verification" ("id" text PRIMARY KEY NOT NULL, "identifier" text NOT NULL, "value" text NOT NULL, "expiresAt" text NOT NULL, "createdAt" text NOT NULL, "updatedAt" text NOT NULL);
        CREATE TABLE "audit_log" ("id" text PRIMARY KEY NOT NULL, "actor_type" text NOT NULL, "actor_id" text, "action" text NOT NULL, "entity" text NOT NULL, "entity_id" text, "at" text NOT NULL, "meta" text);
        CREATE TABLE "change_log" ("seq" integer PRIMARY KEY AUTOINCREMENT, "entity" text NOT NULL, "entity_id" text NOT NULL, "list_id" text, "actor_type" text NOT NULL, "actor_id" text, "at" text NOT NULL, "payload" text);
        CREATE TABLE "client_ops" ("op_id" text PRIMARY KEY NOT NULL, "user_id" text NOT NULL);
        CREATE TABLE "lists" ("id" text PRIMARY KEY NOT NULL, "owner_id" text NOT NULL, "group_id" text, "background_key" text);
        CREATE TABLE "list_groups" ("id" text PRIMARY KEY NOT NULL, "owner_id" text NOT NULL);
        CREATE TABLE "list_members" ("list_id" text NOT NULL, "principal_type" text NOT NULL, "principal_id" text NOT NULL, "role" text NOT NULL, PRIMARY KEY ("list_id", "principal_type", "principal_id"));
        CREATE TABLE "list_invites" ("id" text PRIMARY KEY NOT NULL, "list_id" text NOT NULL, "created_by" text NOT NULL, "used_by" text);
        CREATE TABLE "tasks" ("id" text PRIMARY KEY NOT NULL, "list_id" text NOT NULL, "assignee_type" text, "assignee_id" text);
        CREATE TABLE "task_steps" ("id" text PRIMARY KEY NOT NULL, "task_id" text NOT NULL);
        CREATE TABLE "task_occurrences" ("id" text PRIMARY KEY NOT NULL, "task_id" text NOT NULL);
        CREATE TABLE "tags" ("id" text PRIMARY KEY NOT NULL, "owner_id" text NOT NULL);
        CREATE TABLE "task_tags" ("task_id" text NOT NULL, "tag_id" text NOT NULL, PRIMARY KEY ("task_id", "tag_id"));
        CREATE TABLE "attachments" ("id" text PRIMARY KEY NOT NULL, "task_id" text NOT NULL, "storage_key" text NOT NULL);
        CREATE TABLE "reminders" ("id" text PRIMARY KEY NOT NULL, "task_id" text NOT NULL);
        CREATE TABLE "reminder_fires" ("id" text PRIMARY KEY NOT NULL, "reminder_id" text NOT NULL, "task_id" text NOT NULL);
        CREATE TABLE "agents" ("id" text PRIMARY KEY NOT NULL, "owner_id" text NOT NULL);
        CREATE TABLE "ai_runs" ("id" text PRIMARY KEY NOT NULL, "task_id" text NOT NULL, "agent_id" text NOT NULL);
        CREATE TABLE "task_assignments" ("id" text PRIMARY KEY NOT NULL, "task_id" text NOT NULL, "agent_id" text NOT NULL);
        CREATE TABLE "task_artifacts" ("id" text PRIMARY KEY NOT NULL, "task_id" text NOT NULL, "ai_run_id" text);
        CREATE TABLE "mcp_requests" ("id" text PRIMARY KEY NOT NULL, "agent_id" text NOT NULL);
        CREATE TABLE "notification_channels" ("id" text PRIMARY KEY NOT NULL, "user_id" text NOT NULL);
        CREATE TABLE "push_subscriptions" ("id" text PRIMARY KEY NOT NULL, "user_id" text NOT NULL);
        CREATE TABLE "user_preferences" ("user_id" text NOT NULL, "key" text NOT NULL, PRIMARY KEY ("user_id", "key"));
        CREATE TABLE "share_notification_events" ("id" text PRIMARY KEY NOT NULL, "recipient_id" text NOT NULL, "list_id" text NOT NULL, "actor_id" text NOT NULL);
        CREATE TABLE "reminder_test_logs" ("id" text PRIMARY KEY NOT NULL, "user_id" text NOT NULL);
    `)
}

function seedDatabase(path: string): Database.Database {
    const db = new Database(path)
    createSchema(db)
    db.exec(`
        INSERT INTO "user" ("id", "name", "email", "emailVerified", "image", "disabled", "createdAt", "updatedAt") VALUES
            ('${OWNER_ID}', 'Owner', '${OWNER_EMAIL}', 1, '/api/users/${OWNER_ID}/avatar', 1, '2026-12-01T00:00:00.000Z', '2026-12-02T00:00:00.000Z'),
            ('${OTHER_ID}', 'Other', '${OTHER_EMAIL}', 0, NULL, 0, '2026-12-01T00:00:00.000Z', '2026-12-02T00:00:00.000Z');
        INSERT INTO "session" VALUES ('s1', '${OWNER_ID}', '2027-01-01T00:00:00.000Z'), ('s2', '${OWNER_ID}', '2027-01-02T00:00:00.000Z'), ('s3', '${OTHER_ID}', '2027-01-03T00:00:00.000Z');
        INSERT INTO "account" VALUES
            ('a1', '${OWNER_ID}', 'credential', '${OWNER_ID}', 'hash-1', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z'),
            ('a2', 'github-1', 'github', '${OWNER_ID}', NULL, '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z'),
            ('a3', '${OTHER_ID}', 'credential', '${OTHER_ID}', 'hash-2', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z');
        INSERT INTO "verification" VALUES
            ('v1', '${OWNER_EMAIL}', 'secret', '2027-01-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z'),
            ('v2', '${OTHER_EMAIL}', 'secret-2', '2027-01-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z'),
            ('v3', 'reset-token', '${OWNER_ID}', '2027-01-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z');
        INSERT INTO "list_groups" VALUES ('g1', '${OWNER_ID}'), ('g2', '${OTHER_ID}');
        INSERT INTO "lists" VALUES
            ('l1', '${OWNER_ID}', 'g1', 'custom:${BACKGROUND_KEY}'),
            ('l2', '${OWNER_ID}', 'g1', NULL),
            ('l3', '${OTHER_ID}', 'g2', NULL),
            ('l4', '${OTHER_ID}', NULL, 'custom:${BACKGROUND_KEY}');
        INSERT INTO "list_members" VALUES
            ('l1', 'user', '${OWNER_ID}', 'owner'), ('l2', 'user', '${OWNER_ID}', 'owner'),
            ('l3', 'user', '${OWNER_ID}', 'editor'), ('l3', 'user', '${OTHER_ID}', 'owner'),
            ('l3', 'agent', 'ag1', 'editor'), ('l4', 'user', '${OTHER_ID}', 'owner');
        INSERT INTO "list_invites" VALUES
            ('i1', 'l3', '${OWNER_ID}', NULL), ('i2', 'l3', '${OTHER_ID}', '${OWNER_ID}'),
            ('i3', 'l1', '${OTHER_ID}', NULL), ('i4', 'l4', '${OTHER_ID}', NULL);
        INSERT INTO "tasks" VALUES
            ('t1', 'l1', 'user', '${OTHER_ID}'), ('t4', 'l1', 'agent', 'ag1'),
            ('t2', 'l3', 'user', '${OWNER_ID}'), ('t3', 'l3', 'agent', 'ag1'), ('t5', 'l4', 'user', '${OTHER_ID}');
        INSERT INTO "task_steps" VALUES ('st1', 't1');
        INSERT INTO "task_occurrences" VALUES ('o1', 't1');
        INSERT INTO "tags" VALUES ('tag1', '${OWNER_ID}'), ('tag2', '${OTHER_ID}');
        INSERT INTO "task_tags" VALUES ('t1', 'tag1'), ('t2', 'tag2');
        INSERT INTO "attachments" VALUES ('att1', 't1', '${ATTACHMENT_KEY}');
        INSERT INTO "reminders" VALUES ('r1', 't1');
        INSERT INTO "reminder_fires" VALUES ('f1', 'r1', 't1');
        INSERT INTO "agents" VALUES ('ag1', '${OWNER_ID}'), ('ag2', '${OTHER_ID}');
        INSERT INTO "ai_runs" VALUES ('ar1', 't1', 'ag1');
        INSERT INTO "task_assignments" VALUES ('as1', 't1', 'ag1');
        INSERT INTO "task_artifacts" VALUES ('art1', 't1', 'ar1');
        INSERT INTO "mcp_requests" VALUES ('m1', 'ag1');
        INSERT INTO "notification_channels" VALUES ('c1', '${OWNER_ID}'), ('c2', '${OTHER_ID}');
        INSERT INTO "push_subscriptions" VALUES ('p1', '${OWNER_ID}'), ('p2', '${OTHER_ID}');
        INSERT INTO "user_preferences" VALUES ('${OWNER_ID}', 'theme'), ('${OTHER_ID}', 'theme');
        INSERT INTO "share_notification_events" VALUES
            ('sn1', '${OWNER_ID}', 'l3', '${OTHER_ID}'), ('sn2', '${OTHER_ID}', 'l3', '${OWNER_ID}'),
            ('sn3', '${OTHER_ID}', 'l4', '${OTHER_ID}');
        INSERT INTO "reminder_test_logs" VALUES ('tl1', '${OWNER_ID}');
        INSERT INTO "client_ops" VALUES ('co1', '${OWNER_ID}');
        INSERT INTO "change_log" ("entity", "entity_id", "list_id", "actor_type", "actor_id", "at") VALUES
            ('list', 'l1', 'l1', 'user', '${OTHER_ID}', '2026-12-01T00:00:00.000Z'),
            ('task', 't2', 'l3', 'user', '${OWNER_ID}', '2026-12-01T00:00:00.000Z'),
            ('tag', 'tag1', NULL, 'user', '${OTHER_ID}', '2026-12-01T00:00:00.000Z'),
            ('list', 'l4', 'l4', 'user', '${OTHER_ID}', '2026-12-01T00:00:00.000Z');
        INSERT INTO "audit_log" VALUES ('audit-old', 'system', NULL, 'seed', 'user', '${OTHER_ID}', '2026-12-01T00:00:00.000Z', NULL);
    `)
    return db
}

function createDirs(root: string): { attachmentsDir: string, backgroundsDir: string, avatarsDir: string } {
    const attachmentsDir = join(root, 'attachments')
    const backgroundsDir = join(root, 'backgrounds')
    const avatarsDir = join(root, 'avatars')
    for (const dir of [attachmentsDir, backgroundsDir, avatarsDir]) {
        mkdirSync(dir, { recursive: true })
    }
    writeFileSync(join(attachmentsDir, ATTACHMENT_KEY), 'attachment')
    writeFileSync(join(attachmentsDir, 'other.png'), 'other-attachment')
    writeFileSync(join(backgroundsDir, BACKGROUND_KEY), 'background')
    writeFileSync(join(avatarsDir, OWNER_ID), 'avatar')
    writeFileSync(join(avatarsDir, OTHER_ID), 'other-avatar')
    return { attachmentsDir, backgroundsDir, avatarsDir }
}

function captureIo() {
    const logs: string[] = []
    const errors: string[] = []
    return {
        io: { log: (message: string) => logs.push(message), error: (message: string) => errors.push(message) },
        logs,
        errors,
        allOutput: () => [...logs, ...errors].join('\n'),
    }
}

function fileHash(path: string): string {
    return createHash('sha256').update(readFileSync(path)).digest('hex')
}

function readJsonLog(logs: string[]): { cleanup: Record<string, unknown> } {
    return JSON.parse(logs.join('\n')) as { cleanup: Record<string, unknown> }
}

let root: string
let databasePath: string
let dirs: { attachmentsDir: string, backgroundsDir: string, avatarsDir: string }

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'caomei-user-cleanup-'))
    databasePath = join(root, 'app.sqlite')
    dirs = createDirs(root)
})

afterEach(async () => {
    await rm(root, { recursive: true, force: true })
})

function cliOptions(): UserMaintenanceCliOptions {
    return { now: NOW, backupRoot: root, ...dirs }
}

async function runCli(args: string[], options: Partial<UserMaintenanceCliOptions> = {}) {
    const capture = captureIo()
    const code = await runUserMaintenanceCli(['--database', databasePath, ...args], capture.io, {}, { ...cliOptions(), ...options })
    return { ...capture, code }
}

describe('维护者 CLI 匿名化与物理清理', () => {
    it('匿名化 dry-run / 备份要求 / 确认 / 应用 / 幂等 / 禁止启用或重置', async () => {
        const db = seedDatabase(databasePath)
        db.close()
        const beforeHash = fileHash(databasePath)

        const noBackup = await runCli(['delete', '--user', OWNER_EMAIL, '--anonymize', '--apply', '--confirm', OWNER_EMAIL])
        expect(noBackup.code).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(noBackup.errors.join('\n')).toContain('--backup')
        const sameBackup = await runCli(['delete', '--user', OWNER_EMAIL, '--anonymize', '--backup', databasePath])
        expect(sameBackup.code).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(sameBackup.errors.join('\n')).toContain('不能等于源数据库')
        expect(fileHash(databasePath)).toBe(beforeHash)

        const active = await runCli(['delete', '--user', OTHER_EMAIL, '--anonymize'])
        expect(active.code).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(active.errors.join('\n')).toContain('尚未禁用')

        const preview = await runCli(['delete', '--user', OWNER_EMAIL, '--anonymize', '--json'])
        expect(preview.code).toBe(USER_MAINTENANCE_EXIT_CODES.ok)
        expect(preview.errors).toEqual([])
        expect(readJsonLog(preview.logs).cleanup).toMatchObject({
            action: 'anonymize',
            applied: false,
            changed: true,
            counts: { sessions: 2, accounts: 2, verifications: 2, channels: 1, pushSubscriptions: 1, reminderTestLogs: 1 },
            files: { planned: 1, deleted: 0 },
        })
        expect(fileHash(databasePath)).toBe(beforeHash)
        expect(existsSync(join(dirs.avatarsDir, OWNER_ID))).toBe(true)

        const wrongConfirm = await runCli(
            ['delete', '--user', OWNER_ID, '--anonymize', '--apply', '--confirm', 'wrong', '--backup', join(root, 'wrong.sqlite')],
        )
        expect(wrongConfirm.code).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(wrongConfirm.errors.join('\n')).toContain('必须与目标用户 ID 或邮箱一致')
        expect(existsSync(join(root, 'wrong.sqlite'))).toBe(false)

        const backup = join(root, 'anonymize-backup.sqlite')
        const applied = await runCli(
            ['delete', '--user', OWNER_EMAIL, '--anonymize', '--apply', '--confirm', OWNER_EMAIL, '--backup', backup, '--json'],
        )
        expect(applied.code).toBe(USER_MAINTENANCE_EXIT_CODES.ok)
        expect(applied.errors).toEqual([])
        expect(readJsonLog(applied.logs).cleanup).toMatchObject({
            action: 'anonymize',
            applied: true,
            changed: true,
            confirmedBy: 'email',
            anonymizedEmail: `anonymized-${OWNER_ID}@deleted.invalid`,
            counts: { sessions: 2, accounts: 2, verifications: 2, channels: 1, pushSubscriptions: 1, reminderTestLogs: 1 },
            files: { planned: 1, deleted: 1, failed: 0, skipped: 0 },
        })
        expect(existsSync(backup)).toBe(true)
        expect(existsSync(`${backup}.manifest.json`)).toBe(true)
        expect(existsSync(join(dirs.avatarsDir, OWNER_ID))).toBe(false)
        expect(existsSync(join(dirs.avatarsDir, OTHER_ID))).toBe(true)
        const verifyDb = new Database(databasePath, { readonly: true })
        try {
            const user = verifyDb.prepare('SELECT "email", "name", "emailVerified", "image", "disabled" FROM "user" WHERE "id" = ?')
                .get(OWNER_ID) as { email: string, name: string, emailVerified: number, image: string | null, disabled: number }
            expect(user).toEqual({ email: `anonymized-${OWNER_ID}@deleted.invalid`, name: '已匿名化用户', emailVerified: 0, image: null, disabled: 1 })
            const countOf = (table: string, where = '', param?: string) => {
                const statement = `SELECT COUNT(*) AS count FROM "${table}" ${where}`
                return ((param === undefined ? verifyDb.prepare(statement).get() : verifyDb.prepare(statement).get(param)) as { count: number }).count
            }
            expect(countOf('session', 'WHERE "userId" = ?', OWNER_ID)).toBe(0)
            expect(countOf('account', 'WHERE "userId" = ?', OWNER_ID)).toBe(0)
            expect(countOf('verification', 'WHERE "identifier" = ?', OWNER_EMAIL)).toBe(0)
            expect(countOf('verification')).toBe(1)
            expect(countOf('tasks')).toBe(5)
            expect(countOf('lists')).toBe(4)
            expect(countOf('attachments')).toBe(1)
            const audit = verifyDb.prepare('SELECT "action", "entity", "entity_id" FROM "audit_log" WHERE "action" = ?').get('user_anonymize')
            expect(audit).toEqual({ action: 'user_anonymize', entity: 'user', entity_id: OWNER_ID })
        } finally {
            verifyDb.close()
        }
        for (const secret of ['hash-1', 'hash-2', 'secret-2']) {
            expect(applied.allOutput()).not.toContain(secret)
        }

        const repeated = await runCli(
            ['delete', '--user', OWNER_ID, '--anonymize', '--apply', '--confirm', OWNER_ID, '--backup', join(root, 'anonymize-repeat.sqlite'), '--json'],
        )
        expect(repeated.code).toBe(USER_MAINTENANCE_EXIT_CODES.ok)
        expect(readJsonLog(repeated.logs).cleanup).toMatchObject({
            applied: true,
            changed: false,
            counts: { sessions: 0, accounts: 0, verifications: 0, channels: 0, pushSubscriptions: 0, reminderTestLogs: 0 },
            files: { planned: 1, deleted: 0, missing: 1 },
        })

        const beforeEnable = fileHash(databasePath)
        const enable = await runCli(['enable', '--user', OWNER_ID, '--apply', '--confirm', OWNER_ID])
        expect(enable.code).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(enable.errors.join('\n')).toContain('已匿名化账号不可启用或重置密码')
        expect(fileHash(databasePath)).toBe(beforeEnable)

        const reset = await runCli(['reset-password', '--user', OWNER_ID, '--password-stdin', '--apply', '--confirm', OWNER_ID], {
            readStdin: async () => {
                throw new Error('不应读取密码')
            },
        })
        expect(reset.code).toBe(USER_MAINTENANCE_EXIT_CODES.usage)
        expect(reset.errors.join('\n')).toContain('已匿名化账号不可启用或重置密码')
        expect(reset.errors.join('\n')).not.toContain('不应读取密码')
    }, 20_000)
})
