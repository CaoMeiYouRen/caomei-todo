import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * 共享变更通知：用户偏好与待聚合事件。
 */
export class CreateShareNotificationSchema1798700000000 implements MigrationInterface {
    name = 'CreateShareNotificationSchema1798700000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "user_preferences" (
                "user_id" text NOT NULL,
                "key" text NOT NULL,
                "value" text NOT NULL,
                "updated_at" text NOT NULL,
                PRIMARY KEY ("user_id", "key"),
                FOREIGN KEY ("user_id") REFERENCES "user" ("id") ON DELETE CASCADE
            )
        `)

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "share_notification_events" (
                "id" text PRIMARY KEY NOT NULL,
                "recipient_id" text NOT NULL,
                "list_id" text NOT NULL,
                "task_id" text NOT NULL,
                "actor_id" text NOT NULL,
                "action" text NOT NULL CHECK ("action" IN ('create', 'complete', 'delete')),
                "created_at" text NOT NULL,
                "sent_at" text,
                "attempts" integer NOT NULL DEFAULT 0,
                FOREIGN KEY ("recipient_id") REFERENCES "user" ("id") ON DELETE CASCADE,
                FOREIGN KEY ("list_id") REFERENCES "lists" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_share_notifications_pending" ON "share_notification_events" ("sent_at", "created_at")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "share_notification_events"')
        await queryRunner.query('DROP TABLE IF EXISTS "user_preferences"')
    }
}
