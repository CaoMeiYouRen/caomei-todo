import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * 任务附件索引；文件存本地 ATTACHMENTS_DIR，数据库只存 storage_key。
 */
export class CreateAttachmentTable1798800000000 implements MigrationInterface {
    name = 'CreateAttachmentTable1798800000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "attachments" (
                "id" text PRIMARY KEY NOT NULL,
                "task_id" text NOT NULL,
                "filename" text NOT NULL,
                "mime" text NOT NULL,
                "size" integer NOT NULL,
                "storage_key" text NOT NULL,
                "created_at" text NOT NULL,
                "deleted_at" text,
                FOREIGN KEY ("task_id") REFERENCES "tasks" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "uq_attachments_storage_key" ON "attachments" ("storage_key")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_attachments_task" ON "attachments" ("task_id", "deleted_at")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "attachments"')
    }
}
