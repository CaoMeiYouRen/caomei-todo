import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * M2 提醒：提醒规则与物化投递行。
 */
export class CreateReminderSchema1797200000000 implements MigrationInterface {
    name = 'CreateReminderSchema1797200000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "reminders" (
                "id" text PRIMARY KEY NOT NULL,
                "task_id" text NOT NULL,
                "anchor" text NOT NULL CHECK ("anchor" IN ('due', 'scheduled_start', 'absolute')),
                "offset_seconds" integer,
                "absolute_at" text,
                "channels" text NOT NULL,
                "escalate_after_seconds" integer NOT NULL DEFAULT 300,
                "enabled" integer NOT NULL DEFAULT 1,
                "created_at" text NOT NULL,
                "updated_at" text NOT NULL,
                FOREIGN KEY ("task_id") REFERENCES "tasks" ("id") ON DELETE CASCADE,
                CHECK (
                    ("anchor" = 'absolute' AND "absolute_at" IS NOT NULL AND "offset_seconds" IS NULL)
                    OR
                    ("anchor" IN ('due', 'scheduled_start') AND "offset_seconds" IS NOT NULL AND "absolute_at" IS NULL)
                )
            )
        `)
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_reminders_task" ON "reminders" ("task_id", "enabled")')

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "reminder_fires" (
                "id" text PRIMARY KEY NOT NULL,
                "reminder_id" text NOT NULL,
                "task_id" text NOT NULL,
                "occurrence_at" text NOT NULL DEFAULT '',
                "channel" text NOT NULL,
                "fire_at" text NOT NULL,
                "state" text NOT NULL DEFAULT 'pending'
                    CHECK ("state" IN ('pending', 'sending', 'sent', 'failed', 'acked', 'skipped', 'cancelled')),
                "attempts" integer NOT NULL DEFAULT 0,
                "claimed_at" text,
                "sent_at" text,
                "acked_at" text,
                "last_error" text,
                FOREIGN KEY ("reminder_id") REFERENCES "reminders" ("id") ON DELETE CASCADE,
                FOREIGN KEY ("task_id") REFERENCES "tasks" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_fires_due" ON "reminder_fires" ("state", "fire_at")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_fires_task" ON "reminder_fires" ("task_id", "occurrence_at")')
        await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "uq_reminder_fires_slot" ON "reminder_fires" ("reminder_id", "occurrence_at", "channel")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "reminder_fires"')
        await queryRunner.query('DROP TABLE IF EXISTS "reminders"')
    }
}
