import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * 提醒失败退避：记录下一次可重试时间。
 */
export class AddReminderRetry1797300000000 implements MigrationInterface {
    name = 'AddReminderRetry1797300000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "reminder_fires" ADD COLUMN "next_attempt_at" text')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "reminder_fires" DROP COLUMN "next_attempt_at"')
    }
}
