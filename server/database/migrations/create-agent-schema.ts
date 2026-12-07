import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * M3 agent principal：独立 token、scope、预算与软删除。
 */
export class CreateAgentSchema1797800000000 implements MigrationInterface {
    name = 'CreateAgentSchema1797800000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "agents" (
                "id" text PRIMARY KEY NOT NULL,
                "owner_id" text NOT NULL,
                "name" text NOT NULL,
                "token_hash" text NOT NULL,
                "scopes" text NOT NULL DEFAULT '[]',
                "monthly_budget_usd" real,
                "enabled" integer NOT NULL DEFAULT 1,
                "last_used_at" text,
                "created_at" text NOT NULL,
                "updated_at" text NOT NULL,
                "deleted_at" text,
                FOREIGN KEY ("owner_id") REFERENCES "user" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "uq_agents_token_hash" ON "agents" ("token_hash")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_agents_owner" ON "agents" ("owner_id", "deleted_at")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "agents"')
    }
}
