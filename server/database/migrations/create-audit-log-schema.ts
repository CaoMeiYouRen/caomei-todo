import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * 审计日志：记录 actor、动作、实体与参数摘要，不存正文。
 */
export class CreateAuditLogSchema1798300000000 implements MigrationInterface {
    name = 'CreateAuditLogSchema1798300000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "audit_log" (
                "id" text PRIMARY KEY NOT NULL,
                "actor_type" text NOT NULL CHECK ("actor_type" IN ('user', 'agent', 'system')),
                "actor_id" text,
                "action" text NOT NULL,
                "entity" text NOT NULL,
                "entity_id" text,
                "at" text NOT NULL,
                "meta" text
            )
        `)
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_audit_actor" ON "audit_log" ("actor_type", "actor_id", "at")')
        await queryRunner.query('CREATE INDEX IF NOT EXISTS "idx_audit_entity" ON "audit_log" ("entity", "entity_id", "at")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "audit_log"')
    }
}
