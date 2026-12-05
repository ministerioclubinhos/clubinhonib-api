import { MigrationInterface, QueryRunner } from "typeorm";

export class AlignSchemaBeforePersistAiLessonGenerationJobs1790467199999 implements MigrationInterface {
    name = 'AlignSchemaBeforePersistAiLessonGenerationJobs1790467199999'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE \`lesson_comments\` (\`id\` varchar(36) NOT NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`sectionKey\` varchar(100) NOT NULL, \`commentText\` text NOT NULL, \`isResolved\` tinyint NOT NULL DEFAULT 0, \`authorId\` varchar(36) NOT NULL, \`lesson_id\` varchar(36) NULL, PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`lesson_versions\` (\`id\` varchar(36) NOT NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`stage_id\` varchar(36) NOT NULL, \`versionNumber\` int NOT NULL, \`tiptapAstJson\` json NOT NULL, \`structuredDataJson\` json NULL, \`docxS3Key\` varchar(500) NULL, \`pdfS3Key\` varchar(500) NULL, \`changeSummary\` varchar(255) NULL, \`createdSource\` enum ('AI_GENERATED', 'MANUAL_EDIT', 'REGENERATION') NOT NULL DEFAULT 'AI_GENERATED', \`openai_response_id\` varchar(100) NULL, \`admin_prompt_snapshot\` text NULL, \`admin_prompt_checksum\` char(64) NULL, \`content_checksum\` char(64) NOT NULL, \`createdById\` varchar(36) NOT NULL, UNIQUE INDEX \`uq_lesson_version_stage_number\` (\`stage_id\`, \`versionNumber\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`lesson_stages\` (\`id\` varchar(36) NOT NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`lesson_id\` varchar(36) NOT NULL, \`type\` enum ('LESSON', 'LESSON_VISUALS', 'STANDARD_GAME', 'VERSE_VISUALS', 'VERSE_FIXATION', 'MEDITATION_YOUNGER', 'MEDITATION_OLDER', 'MANUAL_WORK') NOT NULL, \`status\` enum ('NOT_STARTED', 'GENERATING', 'DRAFT', 'PRODUCER_APPROVED', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'FAILED', 'STALE') NOT NULL DEFAULT 'NOT_STARTED', \`current_version_id\` varchar(36) NULL, \`template_key\` varchar(80) NOT NULL, \`template_version\` varchar(32) NOT NULL, \`template_checksum\` char(64) NOT NULL, \`failure_code\` varchar(80) NULL, \`failure_message\` varchar(500) NULL, \`approved_by_id\` varchar(36) NULL, \`approved_at\` datetime NULL, \`lock_version\` int NOT NULL, INDEX \`idx_lesson_stage_lesson_id\` (\`lesson_id\`), INDEX \`idx_lesson_stage_status\` (\`status\`), UNIQUE INDEX \`uq_lesson_stage_type\` (\`lesson_id\`, \`type\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`lessons\` (\`id\` varchar(36) NOT NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`weekNumber\` int NULL, \`theme\` varchar(255) NOT NULL, \`biblicalReference\` varchar(500) NOT NULL, \`status\` enum ('DRAFT', 'IN_PROGRESS', 'PACKAGE_READY', 'IN_REVIEW', 'CHANGES_REQUESTED', 'READY_FOR_PUBLICATION', 'PUBLISHING', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT', \`createdById\` varchar(36) NOT NULL, \`week_material_id\` varchar(36) NULL, INDEX \`idx_lessons_week_material_id\` (\`week_material_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`admin_lesson_prompts\` (\`id\` varchar(36) NOT NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`admin_id\` varchar(36) NOT NULL, \`stage\` enum ('LESSON', 'LESSON_VISUALS', 'STANDARD_GAME', 'VERSE_VISUALS', 'VERSE_FIXATION', 'MEDITATION_YOUNGER', 'MEDITATION_OLDER', 'MANUAL_WORK') NOT NULL, \`custom_prompt\` text NOT NULL, \`lock_version\` int NOT NULL, INDEX \`idx_admin_lesson_prompt_admin\` (\`admin_id\`), UNIQUE INDEX \`uq_admin_lesson_prompt_stage\` (\`admin_id\`, \`stage\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`ALTER TABLE \`lesson_comments\` ADD CONSTRAINT \`FK_e120712049addd4650b9f2b2579\` FOREIGN KEY (\`lesson_id\`) REFERENCES \`lessons\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`lesson_versions\` ADD CONSTRAINT \`FK_454ac23036cf93a1b368dcea667\` FOREIGN KEY (\`stage_id\`) REFERENCES \`lesson_stages\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`lesson_stages\` ADD CONSTRAINT \`fk_lesson_stage_lesson_v2\` FOREIGN KEY (\`lesson_id\`) REFERENCES \`lessons\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`lesson_stages\` DROP FOREIGN KEY \`fk_lesson_stage_lesson_v2\``);
        await queryRunner.query(`ALTER TABLE \`lesson_versions\` DROP FOREIGN KEY \`FK_454ac23036cf93a1b368dcea667\``);
        await queryRunner.query(`ALTER TABLE \`lesson_comments\` DROP FOREIGN KEY \`FK_e120712049addd4650b9f2b2579\``);
        await queryRunner.query(`DROP INDEX \`uq_admin_lesson_prompt_stage\` ON \`admin_lesson_prompts\``);
        await queryRunner.query(`DROP INDEX \`idx_admin_lesson_prompt_admin\` ON \`admin_lesson_prompts\``);
        await queryRunner.query(`DROP TABLE \`admin_lesson_prompts\``);
        await queryRunner.query(`DROP INDEX \`idx_lessons_week_material_id\` ON \`lessons\``);
        await queryRunner.query(`DROP TABLE \`lessons\``);
        await queryRunner.query(`DROP INDEX \`uq_lesson_stage_type\` ON \`lesson_stages\``);
        await queryRunner.query(`DROP INDEX \`idx_lesson_stage_status\` ON \`lesson_stages\``);
        await queryRunner.query(`DROP INDEX \`idx_lesson_stage_lesson_id\` ON \`lesson_stages\``);
        await queryRunner.query(`DROP TABLE \`lesson_stages\``);
        await queryRunner.query(`DROP INDEX \`uq_lesson_version_stage_number\` ON \`lesson_versions\``);
        await queryRunner.query(`DROP TABLE \`lesson_versions\``);
        await queryRunner.query(`DROP TABLE \`lesson_comments\``);
    }

}
