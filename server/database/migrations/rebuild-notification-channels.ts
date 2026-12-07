import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * 外部通道扩展：移除 kind 的固定 CHECK，改由应用层注册表校验。
 *
 * SQLite 不能直接删除 CHECK，使用重建表的方式迁移。
 */
export class RebuildNotificationChannels1797700000000 implements MigrationInterface {
    name = 'RebuildNotificationChannels1797700000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "notification_channels" RENAME TO "notification_channels_old"')
        await queryRunner.query('DROP INDEX IF EXISTS "idx_channels_user"')
        await queryRunner.query(`
            CREATE TABLE "notification_channels" (
                "id" text PRIMARY KEY NOT NULL,
                "user_id" text NOT NULL,
                "kind" text NOT NULL,
                "config_encrypted" text NOT NULL,
                "enabled" integer NOT NULL DEFAULT 1,
                "created_at" text NOT NULL,
                "updated_at" text NOT NULL,
                FOREIGN KEY ("user_id") REFERENCES "user" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query(`
            INSERT INTO "notification_channels"
                ("id", "user_id", "kind", "config_encrypted", "enabled", "created_at", "updated_at")
            SELECT "id", "user_id", "kind", "config_encrypted", "enabled", "created_at", "updated_at"
            FROM "notification_channels_old"
        `)
        await queryRunner.query('DROP TABLE "notification_channels_old"')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_channels_user" ON "notification_channels" ("user_id", "enabled")')
    }

    /**
     * 回滚会丢失新增通道类型；保留当前表，避免数据不可用。
     */
    async down(): Promise<void> {
        // no-op
    }
}
