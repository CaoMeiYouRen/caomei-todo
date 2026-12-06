import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * 测试提醒投递记录。
 */
export class CreateReminderTestLog1797600000000 implements MigrationInterface {
    name = 'CreateReminderTestLog1797600000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "reminder_test_logs" (
                "id" text PRIMARY KEY NOT NULL,
                "user_id" text NOT NULL,
                "channel" text NOT NULL,
                "state" text NOT NULL DEFAULT 'failed' CHECK ("state" IN ('sent', 'failed')),
                "attempts" integer NOT NULL DEFAULT 1,
                "last_error" text,
                "created_at" text NOT NULL,
                FOREIGN KEY ("user_id") REFERENCES "user" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_test_logs_user" ON "reminder_test_logs" ("user_id", "created_at")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "reminder_test_logs"')
    }
}
