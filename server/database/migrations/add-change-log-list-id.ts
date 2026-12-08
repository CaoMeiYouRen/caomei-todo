import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * 变更日志记录所属列表，供共享列表的增量同步按可见性过滤。
 */
export class AddChangeLogListId1798600000000 implements MigrationInterface {
    name = 'AddChangeLogListId1798600000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "change_log" ADD COLUMN "list_id" text')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_change_log_list" ON "change_log" ("list_id", "seq")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP INDEX IF EXISTS "idx_change_log_list"')
        // SQLite 3.35+ 支持 DROP COLUMN；二期数据库按各自语法处理。
        await queryRunner.query('ALTER TABLE "change_log" DROP COLUMN "list_id"')
    }
}
