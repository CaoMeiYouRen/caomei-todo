import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * 增量同步：变更日志与客户端操作幂等表。
 */
export class CreateSyncSchema1797100000000 implements MigrationInterface {
    name = 'CreateSyncSchema1797100000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "change_log" (
                "seq" integer PRIMARY KEY AUTOINCREMENT,
                "entity" text NOT NULL,
                "entity_id" text NOT NULL,
                "op" text NOT NULL CHECK ("op" IN ('create', 'update', 'delete', 'restore')),
                "actor_type" text NOT NULL,
                "actor_id" text,
                "at" text NOT NULL,
                "payload" text
            )
        `)
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_changes_seq" ON "change_log" ("seq")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_changes_actor" ON "change_log" ("actor_id", "seq")')

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "client_ops" (
                "op_id" text PRIMARY KEY NOT NULL,
                "user_id" text NOT NULL,
                "entity" text NOT NULL,
                "entity_id" text NOT NULL,
                "applied_at" text NOT NULL,
                "result" text
            )
        `)
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_client_ops_user" ON "client_ops" ("user_id", "applied_at")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "client_ops"')
        await queryRunner.query('DROP TABLE IF EXISTS "change_log"')
    }
}
