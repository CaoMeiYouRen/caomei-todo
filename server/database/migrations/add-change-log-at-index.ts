import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * change_log 保留清理按 at 过滤，补索引避免 tick 清理整表扫描。
 */
export class AddChangeLogAtIndex1799000000000 implements MigrationInterface {
    name = 'AddChangeLogAtIndex1799000000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_change_log_at" ON "change_log" ("at")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP INDEX IF EXISTS "idx_change_log_at"')
    }
}
