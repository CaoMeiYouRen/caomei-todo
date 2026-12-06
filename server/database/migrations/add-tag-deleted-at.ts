import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * 标签软删除：删除后保留关联，恢复同名标签时一并恢复。
 */
export class AddTagDeletedAt1797000000000 implements MigrationInterface {
    name = 'AddTagDeletedAt1797000000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "tags" ADD COLUMN "deleted_at" text')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "tags" DROP COLUMN "deleted_at"')
    }
}
