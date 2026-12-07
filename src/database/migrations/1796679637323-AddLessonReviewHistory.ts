import { MigrationInterface, QueryRunner } from "typeorm";

export class AddLessonReviewHistory1796679637323 implements MigrationInterface {
    name = 'AddLessonReviewHistory1796679637323'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE \`lesson_review_events\` (\`id\` varchar(36) NOT NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`lesson_id\` varchar(36) NOT NULL, \`action\` enum ('CREATE', 'GENERATE_STAGE', 'REGENERATE_IMAGES', 'REGENERATE_COVER', 'SAVE_CONTENT', 'COMPLETE_STAGE', 'SUBMIT_PACKAGE', 'APPROVE_STAGE', 'REQUEST_CHANGES', 'REOPEN_STAGE', 'CHANGE_VERSE', 'RESOLVE_COMMENT', 'PUBLISH', 'ARCHIVE', 'UNARCHIVE', 'DELETE') NOT NULL, \`stage_type\` enum ('LESSON', 'LESSON_VISUALS', 'STANDARD_GAME', 'VERSE_VISUALS', 'VERSE_FIXATION', 'MEDITATION_YOUNGER', 'MEDITATION_OLDER', 'MANUAL_WORK') NULL, \`from_lesson_status\` enum ('DRAFT', 'IN_PROGRESS', 'PACKAGE_READY', 'IN_REVIEW', 'CHANGES_REQUESTED', 'READY_FOR_PUBLICATION', 'PUBLISHING', 'PUBLISHED', 'ARCHIVED') NULL, \`to_lesson_status\` enum ('DRAFT', 'IN_PROGRESS', 'PACKAGE_READY', 'IN_REVIEW', 'CHANGES_REQUESTED', 'READY_FOR_PUBLICATION', 'PUBLISHING', 'PUBLISHED', 'ARCHIVED') NULL, \`from_stage_status\` enum ('NOT_STARTED', 'GENERATING', 'DRAFT', 'PRODUCER_APPROVED', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'FAILED', 'STALE') NULL, \`to_stage_status\` enum ('NOT_STARTED', 'GENERATING', 'DRAFT', 'PRODUCER_APPROVED', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'FAILED', 'STALE') NULL, \`note\` text NULL, \`version_id\` varchar(36) NULL, \`week_material_id\` varchar(36) NULL, \`actor_id\` varchar(36) NULL, \`actor_name\` varchar(255) NULL, INDEX \`idx_lesson_review_event_lesson_created\` (\`lesson_id\`, \`createdAt\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`ALTER TABLE \`lesson_comments\` ADD \`author_name\` varchar(255) NULL`);
        await queryRunner.query(`ALTER TABLE \`lesson_review_events\` ADD CONSTRAINT \`fk_lesson_review_event_lesson\` FOREIGN KEY (\`lesson_id\`) REFERENCES \`lessons\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`lesson_review_events\` DROP FOREIGN KEY \`fk_lesson_review_event_lesson\``);
        await queryRunner.query(`ALTER TABLE \`lesson_comments\` DROP COLUMN \`author_name\``);
        await queryRunner.query(`DROP INDEX \`idx_lesson_review_event_lesson_created\` ON \`lesson_review_events\``);
        await queryRunner.query(`DROP TABLE \`lesson_review_events\``);
    }

}
