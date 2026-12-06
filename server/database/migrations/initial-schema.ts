import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * 初始 schema：用户与会话。
 *
 * 时间统一存 UTC ISO 文本；主键为 UUIDv7 文本。
 */
export class InitialSchema1796500000000 implements MigrationInterface {
    name = 'InitialSchema1796500000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "users" (
                "id" text PRIMARY KEY NOT NULL,
                "username" text NOT NULL,
                "password_hash" text NOT NULL,
                "created_at" text NOT NULL,
                "updated_at" text NOT NULL
            )
        `)
        await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "idx_users_username" ON "users" ("username")')

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "sessions" (
                "id" text PRIMARY KEY NOT NULL,
                "user_id" text NOT NULL,
                "token_hash" text NOT NULL,
                "expires_at" text NOT NULL,
                "created_at" text NOT NULL,
                FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "idx_sessions_token_hash" ON "sessions" ("token_hash")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_sessions_user_id" ON "sessions" ("user_id")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_sessions_expires_at" ON "sessions" ("expires_at")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "sessions"')
        await queryRunner.query('DROP TABLE IF EXISTS "users"')
    }
}
