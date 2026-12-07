import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * AI 运行记录：一次 attempt 一条，记录模型、tokens 与成本。
 */
export class CreateAiRunSchema1798000000000 implements MigrationInterface {
    name = 'CreateAiRunSchema1798000000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "ai_runs" (
                "id" text PRIMARY KEY NOT NULL,
                "task_id" text NOT NULL,
                "agent_id" text NOT NULL,
                "attempt" integer NOT NULL,
                "status" text NOT NULL DEFAULT 'running'
                    CHECK ("status" IN ('running', 'succeeded', 'failed', 'cancelled')),
                "model" text,
                "tokens_in" integer NOT NULL DEFAULT 0,
                "tokens_out" integer NOT NULL DEFAULT 0,
                "cost_usd" real NOT NULL DEFAULT 0,
                "started_at" text NOT NULL,
                "finished_at" text,
                "last_error" text,
                FOREIGN KEY ("task_id") REFERENCES "tasks" ("id") ON DELETE CASCADE,
                FOREIGN KEY ("agent_id") REFERENCES "agents" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "uq_ai_runs_attempt" ON "ai_runs" ("task_id", "attempt")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_ai_runs_task" ON "ai_runs" ("task_id", "attempt")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_ai_runs_agent" ON "ai_runs" ("agent_id", "started_at")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "ai_runs"')
    }
}
