import type { MigrationInterface, QueryRunner } from 'typeorm'

export class AddListBackgroundKey1798900000000 implements MigrationInterface {
    name = 'AddListBackgroundKey1798900000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "lists" ADD COLUMN "background_key" text')
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "lists" DROP COLUMN "background_key"')
    }
}
