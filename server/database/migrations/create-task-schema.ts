import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * M1 领域模型：列表、分组、任务、步骤、标签与 occurrence。
 */
export class CreateTaskSchema1796700000000 implements MigrationInterface {
    name = 'CreateTaskSchema1796700000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "list_groups" (
                "id" text PRIMARY KEY NOT NULL,
                "owner_id" text NOT NULL,
                "name" text NOT NULL,
                "sort_order" integer NOT NULL DEFAULT 0,
                "created_at" text NOT NULL,
                "updated_at" text NOT NULL,
                "deleted_at" text,
                FOREIGN KEY ("owner_id") REFERENCES "user" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_list_groups_owner" ON "list_groups" ("owner_id", "deleted_at")')

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "lists" (
                "id" text PRIMARY KEY NOT NULL,
                "owner_id" text NOT NULL,
                "group_id" text,
                "name" text NOT NULL,
                "color" text,
                "icon" text,
                "sort_order" integer NOT NULL DEFAULT 0,
                "version" integer NOT NULL DEFAULT 0,
                "created_at" text NOT NULL,
                "updated_at" text NOT NULL,
                "deleted_at" text,
                FOREIGN KEY ("owner_id") REFERENCES "user" ("id") ON DELETE CASCADE,
                FOREIGN KEY ("group_id") REFERENCES "list_groups" ("id") ON DELETE SET NULL
            )
        `)
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_lists_owner" ON "lists" ("owner_id", "deleted_at")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_lists_group" ON "lists" ("group_id")')

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "tasks" (
                "id" text PRIMARY KEY NOT NULL,
                "list_id" text NOT NULL,
                "title" text NOT NULL,
                "notes" text,
                "status" text NOT NULL DEFAULT 'todo'
                    CHECK ("status" IN ('todo', 'doing', 'blocked_on_agent', 'awaiting_human', 'done', 'cancelled')),
                "importance" integer NOT NULL DEFAULT 0,
                "due_at" text,
                "due_tz" text,
                "scheduled_start" text,
                "scheduled_end" text,
                "tz" text,
                "rrule" text,
                "rrule_dtstart" text,
                "next_occurrence_at" text,
                "my_day_on" text,
                "assignee_type" text CHECK ("assignee_type" IN ('user', 'agent')),
                "assignee_id" text,
                "sort_order" integer NOT NULL DEFAULT 0,
                "version" integer NOT NULL DEFAULT 0,
                "created_at" text NOT NULL,
                "updated_at" text NOT NULL,
                "completed_at" text,
                "deleted_at" text,
                FOREIGN KEY ("list_id") REFERENCES "lists" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_tasks_list" ON "tasks" ("list_id", "deleted_at", "sort_order")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_tasks_status" ON "tasks" ("status", "deleted_at")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_tasks_due" ON "tasks" ("due_at")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_tasks_my_day" ON "tasks" ("my_day_on")')

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "task_steps" (
                "id" text PRIMARY KEY NOT NULL,
                "task_id" text NOT NULL,
                "title" text NOT NULL,
                "done" integer NOT NULL DEFAULT 0,
                "sort_order" integer NOT NULL DEFAULT 0,
                "created_at" text NOT NULL,
                "updated_at" text NOT NULL,
                FOREIGN KEY ("task_id") REFERENCES "tasks" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_task_steps_task" ON "task_steps" ("task_id", "sort_order")')

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "tags" (
                "id" text PRIMARY KEY NOT NULL,
                "owner_id" text NOT NULL,
                "name" text NOT NULL,
                "color" text,
                FOREIGN KEY ("owner_id") REFERENCES "user" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "uq_tags_owner_name" ON "tags" ("owner_id", "name")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_tags_owner" ON "tags" ("owner_id")')

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "task_tags" (
                "task_id" text NOT NULL,
                "tag_id" text NOT NULL,
                PRIMARY KEY ("task_id", "tag_id"),
                FOREIGN KEY ("task_id") REFERENCES "tasks" ("id") ON DELETE CASCADE,
                FOREIGN KEY ("tag_id") REFERENCES "tags" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_task_tags_tag" ON "task_tags" ("tag_id")')

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "task_occurrences" (
                "id" text PRIMARY KEY NOT NULL,
                "task_id" text NOT NULL,
                "occurrence_at" text NOT NULL,
                "state" text NOT NULL DEFAULT 'done' CHECK ("state" IN ('done', 'skipped')),
                "resolved_at" text NOT NULL,
                "created_at" text NOT NULL,
                FOREIGN KEY ("task_id") REFERENCES "tasks" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "uq_task_occurrences_task_time" ON "task_occurrences" ("task_id", "occurrence_at")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "task_occurrences"')
        await queryRunner.query('DROP TABLE IF EXISTS "task_tags"')
        await queryRunner.query('DROP TABLE IF EXISTS "tags"')
        await queryRunner.query('DROP TABLE IF EXISTS "task_steps"')
        await queryRunner.query('DROP TABLE IF EXISTS "tasks"')
        await queryRunner.query('DROP TABLE IF EXISTS "lists"')
        await queryRunner.query('DROP TABLE IF EXISTS "list_groups"')
    }
}
