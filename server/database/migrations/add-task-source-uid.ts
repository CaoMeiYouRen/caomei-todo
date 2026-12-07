import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * ICS 导入的稳定 UID：外部 VTODO 重复导入时据此识别同一条任务。
 */
export class AddTaskSourceUid1798400000000 implements MigrationInterface {
    name = 'AddTaskSourceUid1798400000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "tasks" ADD COLUMN "source_uid" text')
        await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "uq_tasks_source_uid" ON "tasks" ("source_uid") WHERE "source_uid" IS NOT NULL')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP INDEX IF EXISTS "uq_tasks_source_uid"')
        await queryRunner.query('ALTER TABLE "tasks" DROP COLUMN "source_uid"')
    }
}
