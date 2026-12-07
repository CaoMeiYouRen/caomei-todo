import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * MCP 写操作幂等表：同一 agent + 工具 + client_request_id 只处理一次。
 */
export class CreateMcpRequestSchema1798200000000 implements MigrationInterface {
    name = 'CreateMcpRequestSchema1798200000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS "mcp_requests" (
                "id" text PRIMARY KEY NOT NULL,
                "agent_id" text NOT NULL,
                "tool" text NOT NULL,
                "client_request_id" text NOT NULL,
                "request_hash" text NOT NULL,
                "status" text NOT NULL DEFAULT 'pending'
                    CHECK ("status" IN ('pending', 'succeeded', 'failed')),
                "response" text,
                "last_error" text,
                "created_at" text NOT NULL,
                "finished_at" text,
                FOREIGN KEY ("agent_id") REFERENCES "agents" ("id") ON DELETE CASCADE
            )
        `)
        await queryRunner.query('CREATE UNIQUE INDEX IF NOT EXISTS "uq_mcp_requests_key" ON "mcp_requests" ("agent_id", "tool", "client_request_id")')
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "mcp_requests"')
    }
}
