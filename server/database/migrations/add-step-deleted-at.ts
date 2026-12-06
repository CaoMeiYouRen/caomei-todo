import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * 步骤软删除：与任务一致，删除后保留数据以便恢复。
 */
export class AddTaskStepDeletedAt1796800000000 implements MigrationInterface {
    name = 'AddTaskStepDeletedAt1796800000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "task_steps" ADD COLUMN "deleted_at" text')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "task_steps" DROP COLUMN "deleted_at"')
    }
}
