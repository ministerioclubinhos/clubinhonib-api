import { MigrationInterface, QueryRunner } from "typeorm";

export class RecordStudioReviewActorRole1796701443993 implements MigrationInterface {
    name = 'RecordStudioReviewActorRole1796701443993'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`lesson_review_events\` ADD \`actor_role\` enum ('admin', 'teacher', 'coordinator') NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`lesson_review_events\` DROP COLUMN \`actor_role\``);
    }

}
