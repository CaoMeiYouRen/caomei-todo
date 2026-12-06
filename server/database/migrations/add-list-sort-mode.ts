import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * 列表排序模式：手动 / 到期 / 重要 / 字母 / 创建时间。
 */
export class AddListSortMode1796900000000 implements MigrationInterface {
    name = 'AddListSortMode1796900000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "lists" ADD COLUMN "sort_mode" text NOT NULL DEFAULT \'manual\'')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "lists" DROP COLUMN "sort_mode"')
    }
}
