import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * 任务产出物：URL / 文件 / 摘要 / diff 引用。
 */
export class CreateArtifactSchema1798100000000 implements MigrationInterface {
    name = 'CreateArtifactSchema1798100000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "task_artifacts" (
                "id" text PRIMARY KEY NOT NULL,
                "task_id" text NOT NULL,
                "ai_run_id" text,
                "kind" text NOT NULL CHECK ("kind" IN ('url', 'file', 'summary', 'diff')),
                "label" text NOT NULL,
                "location" text NOT NULL,
                "metadata" text,
                "created_at" text NOT NULL,
                FOREIGN KEY ("task_id") REFERENCES "tasks" ("id") ON DELETE CASCADE,
                FOREIGN KEY ("ai_run_id") REFERENCES "ai_runs" ("id") ON DELETE SET NULL
            )
        `)
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_task_artifacts_task" ON "task_artifacts" ("task_id", "created_at")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "task_artifacts"')
    }
}
