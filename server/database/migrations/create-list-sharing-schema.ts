import type { MigrationInterface, QueryRunner } from 'typeorm'

/** 迁移与外部补偿共用的查询入口。 */
interface QueryExecutor {
    query: (sql: string, parameters?: unknown[]) => Promise<unknown>
}

/**
 * 为还没有成员记录的历史列表补一条 owner 成员。
 *
 * 迁移执行时跑一次；后续若发现历史库缺 owner 行，也可单独调用，重复执行不会产生重复成员。
 */
export async function backfillListOwners(executor: QueryExecutor): Promise<void> {
    await executor.query(
        `INSERT INTO list_members (list_id, principal_type, principal_id, role, created_at, updated_at, deleted_at)
         SELECT l.id, 'user', l.owner_id, 'owner', l.created_at, l.updated_at, NULL
         FROM lists l
         WHERE NOT EXISTS (
             SELECT 1 FROM list_members m
             WHERE m.list_id = l.id AND m.principal_type = 'user' AND m.principal_id = l.owner_id
         )`,
    )
}

/**
 * 列表共享权限底座：成员与邀请码。
 *
 * 成员用多态 principal（user / agent）标识，按架构 §5.2 不建 user 外键；
 * 角色只到列表级（owner / editor / viewer），owner 由 lists.owner_id 决定并由成员行冗余保存。
 */
export class CreateListSharingSchema1798500000000 implements MigrationInterface {
    name = 'CreateListSharingSchema1798500000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "list_members" (
                "list_id" text NOT NULL,
                "principal_type" text NOT NULL
                    CHECK ("principal_type" IN ('user', 'agent')),
                "principal_id" text NOT NULL,
                "role" text NOT NULL DEFAULT 'viewer'
                    CHECK ("role" IN ('owner', 'editor', 'viewer')),
                "created_at" text NOT NULL,
                "updated_at" text NOT NULL,
                "deleted_at" text,
                PRIMARY KEY ("list_id", "principal_type", "principal_id"),
                FOREIGN KEY ("list_id") REFERENCES "lists" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_list_members_list" ON "list_members" ("list_id", "deleted_at")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_list_members_principal" ON "list_members" ("principal_type", "principal_id", "deleted_at")')

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "list_invites" (
                "id" text PRIMARY KEY NOT NULL,
                "list_id" text NOT NULL,
                "code_hash" text NOT NULL,
                "role" text NOT NULL DEFAULT 'viewer'
                    CHECK ("role" IN ('editor', 'viewer')),
                "created_by" text NOT NULL,
                "expires_at" text,
                "revoked_at" text,
                "used_at" text,
                "used_by" text,
                "created_at" text NOT NULL,
                "updated_at" text NOT NULL,
                FOREIGN KEY ("list_id") REFERENCES "lists" ("id") ON DELETE CASCADE,
                FOREIGN KEY ("created_by") REFERENCES "user" ("id") ON DELETE CASCADE,
                FOREIGN KEY ("used_by") REFERENCES "user" ("id") ON DELETE SET NULL
            )
        `)
        await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "uq_list_invites_code_hash" ON "list_invites" ("code_hash")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_list_invites_list" ON "list_invites" ("list_id", "used_at")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_list_invites_creator" ON "list_invites" ("created_by")')

        await backfillListOwners(queryRunner)
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "list_invites"')
        await queryRunner.query('DROP TABLE IF EXISTS "list_members"')
    }
}
