import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * M2 外部推送通道：配置密文存储。
 */
export class CreateChannelSchema1797500000000 implements MigrationInterface {
    name = 'CreateChannelSchema1797500000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "notification_channels" (
                "id" text PRIMARY KEY NOT NULL,
                "user_id" text NOT NULL,
                "kind" text NOT NULL CHECK ("kind" IN ('feishu', 'serverchan', 'email', 'ntfy')),
                "config_encrypted" text NOT NULL,
                "enabled" integer NOT NULL DEFAULT 1,
                "created_at" text NOT NULL,
                "updated_at" text NOT NULL,
                FOREIGN KEY ("user_id") REFERENCES "user" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_channels_user" ON "notification_channels" ("user_id", "enabled")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "notification_channels"')
    }
}
