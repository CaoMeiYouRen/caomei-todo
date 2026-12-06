import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * M2 Web Push：浏览器订阅。
 */
export class CreatePushSchema1797400000000 implements MigrationInterface {
    name = 'CreatePushSchema1797400000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "push_subscriptions" (
                "id" text PRIMARY KEY NOT NULL,
                "user_id" text NOT NULL,
                "endpoint" text NOT NULL,
                "endpoint_hash" text NOT NULL,
                "p256dh" text NOT NULL,
                "auth" text NOT NULL,
                "ua" text,
                "created_at" text NOT NULL,
                "last_seen_at" text NOT NULL,
                "failed_count" integer NOT NULL DEFAULT 0,
                "disabled_at" text,
                FOREIGN KEY ("user_id") REFERENCES "user" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "uq_push_endpoint" ON "push_subscriptions" ("endpoint_hash")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_push_user" ON "push_subscriptions" ("user_id", "disabled_at")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "push_subscriptions"')
    }
}
