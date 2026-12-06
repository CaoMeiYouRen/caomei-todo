import type { MigrationInterface, QueryRunner } from 'typeorm'

/**
 * 清理旧的自定义认证表；认证已迁移到 better-auth（user / session / account / verification）。
 */
export class DropLegacyAuth1796600000000 implements MigrationInterface {
    name = 'DropLegacyAuth1796600000000'

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP TABLE IF EXISTS "sessions"')
        await queryRunner.query('DROP TABLE IF EXISTS "users"')
    }

    async down(): Promise<void> {
        // 旧表已废弃，不提供回滚；需要时从备份恢复。
    }
}
