import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * 任务指派历史：每次指派 / 重派 / 驳回重试写一条，保留快照与 attempt。
 */
export class CreateAssignmentSchema1797900000000 implements MigrationInterface {
    name = 'CreateAssignmentSchema1797900000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "task_assignments" (
                "id" text PRIMARY KEY NOT NULL,
                "task_id" text NOT NULL,
                "agent_id" text NOT NULL,
                "attempt" integer NOT NULL,
                "snapshot" text NOT NULL,
                "status" text NOT NULL DEFAULT 'active'
                    CHECK ("status" IN ('active', 'completed', 'rejected', 'failed', 'superseded')),
                "rejection_reason" text,
                "last_error" text,
                "next_retry_at" text,
                "assigned_at" text NOT NULL,
                "finished_at" text,
                FOREIGN KEY ("task_id") REFERENCES "tasks" ("id") ON DELETE CASCADE,
                FOREIGN KEY ("agent_id") REFERENCES "agents" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "uq_task_assignments_attempt" ON "task_assignments" ("task_id", "attempt")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_task_assignments_task" ON "task_assignments" ("task_id", "attempt")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_task_assignments_agent" ON "task_assignments" ("agent_id", "status")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "task_assignments"')
    }
}
