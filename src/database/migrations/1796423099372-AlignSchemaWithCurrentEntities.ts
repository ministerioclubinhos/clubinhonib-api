import { MigrationInterface, QueryRunner } from "typeorm";

export class AlignSchemaWithCurrentEntities1796423099372 implements MigrationInterface {
    name = 'AlignSchemaWithCurrentEntities1796423099372'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`image_section_celebrations\` DROP FOREIGN KEY \`FK_isc_section\``);
        await queryRunner.query(`ALTER TABLE \`image_section_celebrations\` DROP FOREIGN KEY \`FK_isc_user\``);
        await queryRunner.query(`DROP INDEX \`IDX_image_celebration_pair\` ON \`image_section_celebrations\``);
        await queryRunner.query(`DROP INDEX \`IDX_f36243f5be6e6ff29cdd652009\` ON \`week_material_pages\``);
        await queryRunner.query(`CREATE TABLE \`play_categories\` (\`id\` varchar(36) NOT NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`name\` varchar(100) NOT NULL, \`slug\` varchar(120) NOT NULL, \`position\` int NOT NULL DEFAULT '0', UNIQUE INDEX \`IDX_0eb57ed27eb770bddcfce6da8a\` (\`slug\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`play_favorites\` (\`id\` varchar(36) NOT NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`media_item_id\` varchar(36) NOT NULL, \`user_id\` varchar(36) NOT NULL, UNIQUE INDEX \`UQ_play_favorites_user_media\` (\`user_id\`, \`media_item_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`play_video_progress\` (\`id\` varchar(36) NOT NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`media_item_id\` varchar(36) NOT NULL, \`user_id\` varchar(36) NOT NULL, \`position_seconds\` int NOT NULL DEFAULT '0', \`duration_seconds\` int NULL, \`completed\` tinyint NOT NULL DEFAULT 0, UNIQUE INDEX \`UQ_play_video_progress_user_media\` (\`user_id\`, \`media_item_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`play_video_views\` (\`id\` varchar(36) NOT NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`media_item_id\` varchar(36) NOT NULL, \`user_id\` varchar(36) NOT NULL, INDEX \`IDX_play_video_views_media_item\` (\`media_item_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`ai_provider_settings\` (\`provider\` varchar(50) NOT NULL, \`settings\` text NOT NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), PRIMARY KEY (\`provider\`)) ENGINE=InnoDB`);
        await queryRunner.query(`ALTER TABLE \`pagelas\` ADD \`created_by_user_id\` varchar(36) NULL`);
        await queryRunner.query(`ALTER TABLE \`pagelas\` ADD \`updated_by_user_id\` varchar(36) NULL`);
        await queryRunner.query(`ALTER TABLE \`accepted_christs\` ADD \`created_by_user_id\` varchar(36) NULL`);
        await queryRunner.query(`ALTER TABLE \`children\` ADD \`deactivatedAt\` date NULL`);
        await queryRunner.query(`ALTER TABLE \`children\` ADD \`created_by_user_id\` varchar(36) NULL`);
        await queryRunner.query(`ALTER TABLE \`children\` ADD \`updated_by_user_id\` varchar(36) NULL`);
        await queryRunner.query(`ALTER TABLE \`videos_pages\` ADD \`play_category_id\` varchar(36) NULL`);
        await queryRunner.query(`ALTER TABLE \`lessons\` ADD \`editorial_purpose\` text NULL`);
        await queryRunner.query(`CREATE UNIQUE INDEX \`IDX_d844da9fbf8c6424be16c1c693\` ON \`image_section_celebrations\` (\`sectionId\`, \`userId\`)`);
        await queryRunner.query(`ALTER TABLE \`pagelas\` ADD CONSTRAINT \`FK_63448dca9e6d7a86b43e46a0a52\` FOREIGN KEY (\`created_by_user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`pagelas\` ADD CONSTRAINT \`FK_869b13d0b7f13a13525d80ba4e3\` FOREIGN KEY (\`updated_by_user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`accepted_christs\` ADD CONSTRAINT \`FK_299fd5e55e96452f2100f1c5cd7\` FOREIGN KEY (\`created_by_user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`children\` ADD CONSTRAINT \`FK_694971ae714d3641af8e5905ad0\` FOREIGN KEY (\`created_by_user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`children\` ADD CONSTRAINT \`FK_6c1eda2744729481b6ff7a353e9\` FOREIGN KEY (\`updated_by_user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`image_section_celebrations\` ADD CONSTRAINT \`FK_a2f828df71e20d4ea8be2f32b9d\` FOREIGN KEY (\`sectionId\`) REFERENCES \`image_sections\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`image_section_celebrations\` ADD CONSTRAINT \`FK_79e20bc6c9c1cd3b60dd6ef11fe\` FOREIGN KEY (\`userId\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`play_favorites\` ADD CONSTRAINT \`FK_67786dbb836a12777d2493b3545\` FOREIGN KEY (\`media_item_id\`) REFERENCES \`media_items\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`play_favorites\` ADD CONSTRAINT \`FK_358a1f7d714bc406a46d7843d45\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`play_video_progress\` ADD CONSTRAINT \`FK_72e2f4684ffe3d775147099b26b\` FOREIGN KEY (\`media_item_id\`) REFERENCES \`media_items\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`play_video_progress\` ADD CONSTRAINT \`FK_4c1715f755ee4df861fdd083bf0\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`play_video_views\` ADD CONSTRAINT \`FK_2a51e3873ed780c74562be26562\` FOREIGN KEY (\`media_item_id\`) REFERENCES \`media_items\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`play_video_views\` ADD CONSTRAINT \`FK_ca7af8027cbae6a084276b17ce8\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`videos_pages\` ADD CONSTRAINT \`FK_7046d0bda2c6078e32b0a24cf03\` FOREIGN KEY (\`play_category_id\`) REFERENCES \`play_categories\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`videos_pages\` DROP FOREIGN KEY \`FK_7046d0bda2c6078e32b0a24cf03\``);
        await queryRunner.query(`ALTER TABLE \`play_video_views\` DROP FOREIGN KEY \`FK_ca7af8027cbae6a084276b17ce8\``);
        await queryRunner.query(`ALTER TABLE \`play_video_views\` DROP FOREIGN KEY \`FK_2a51e3873ed780c74562be26562\``);
        await queryRunner.query(`ALTER TABLE \`play_video_progress\` DROP FOREIGN KEY \`FK_4c1715f755ee4df861fdd083bf0\``);
        await queryRunner.query(`ALTER TABLE \`play_video_progress\` DROP FOREIGN KEY \`FK_72e2f4684ffe3d775147099b26b\``);
        await queryRunner.query(`ALTER TABLE \`play_favorites\` DROP FOREIGN KEY \`FK_358a1f7d714bc406a46d7843d45\``);
        await queryRunner.query(`ALTER TABLE \`play_favorites\` DROP FOREIGN KEY \`FK_67786dbb836a12777d2493b3545\``);
        await queryRunner.query(`ALTER TABLE \`image_section_celebrations\` DROP FOREIGN KEY \`FK_79e20bc6c9c1cd3b60dd6ef11fe\``);
        await queryRunner.query(`ALTER TABLE \`image_section_celebrations\` DROP FOREIGN KEY \`FK_a2f828df71e20d4ea8be2f32b9d\``);
        await queryRunner.query(`ALTER TABLE \`children\` DROP FOREIGN KEY \`FK_6c1eda2744729481b6ff7a353e9\``);
        await queryRunner.query(`ALTER TABLE \`children\` DROP FOREIGN KEY \`FK_694971ae714d3641af8e5905ad0\``);
        await queryRunner.query(`ALTER TABLE \`accepted_christs\` DROP FOREIGN KEY \`FK_299fd5e55e96452f2100f1c5cd7\``);
        await queryRunner.query(`ALTER TABLE \`pagelas\` DROP FOREIGN KEY \`FK_869b13d0b7f13a13525d80ba4e3\``);
        await queryRunner.query(`ALTER TABLE \`pagelas\` DROP FOREIGN KEY \`FK_63448dca9e6d7a86b43e46a0a52\``);
        await queryRunner.query(`DROP INDEX \`IDX_d844da9fbf8c6424be16c1c693\` ON \`image_section_celebrations\``);
        await queryRunner.query(`ALTER TABLE \`lessons\` DROP COLUMN \`editorial_purpose\``);
        await queryRunner.query(`ALTER TABLE \`videos_pages\` DROP COLUMN \`play_category_id\``);
        await queryRunner.query(`ALTER TABLE \`children\` DROP COLUMN \`updated_by_user_id\``);
        await queryRunner.query(`ALTER TABLE \`children\` DROP COLUMN \`created_by_user_id\``);
        await queryRunner.query(`ALTER TABLE \`children\` DROP COLUMN \`deactivatedAt\``);
        await queryRunner.query(`ALTER TABLE \`accepted_christs\` DROP COLUMN \`created_by_user_id\``);
        await queryRunner.query(`ALTER TABLE \`pagelas\` DROP COLUMN \`updated_by_user_id\``);
        await queryRunner.query(`ALTER TABLE \`pagelas\` DROP COLUMN \`created_by_user_id\``);
        await queryRunner.query(`DROP TABLE \`ai_provider_settings\``);
        await queryRunner.query(`DROP INDEX \`IDX_play_video_views_media_item\` ON \`play_video_views\``);
        await queryRunner.query(`DROP TABLE \`play_video_views\``);
        await queryRunner.query(`DROP INDEX \`UQ_play_video_progress_user_media\` ON \`play_video_progress\``);
        await queryRunner.query(`DROP TABLE \`play_video_progress\``);
        await queryRunner.query(`DROP INDEX \`UQ_play_favorites_user_media\` ON \`play_favorites\``);
        await queryRunner.query(`DROP TABLE \`play_favorites\``);
        await queryRunner.query(`DROP INDEX \`IDX_0eb57ed27eb770bddcfce6da8a\` ON \`play_categories\``);
        await queryRunner.query(`DROP TABLE \`play_categories\``);
        await queryRunner.query(`CREATE UNIQUE INDEX \`IDX_f36243f5be6e6ff29cdd652009\` ON \`week_material_pages\` (\`source_lesson_id\`)`);
        await queryRunner.query(`CREATE UNIQUE INDEX \`IDX_image_celebration_pair\` ON \`image_section_celebrations\` (\`sectionId\`, \`userId\`)`);
        await queryRunner.query(`ALTER TABLE \`image_section_celebrations\` ADD CONSTRAINT \`FK_isc_user\` FOREIGN KEY (\`userId\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`image_section_celebrations\` ADD CONSTRAINT \`FK_isc_section\` FOREIGN KEY (\`sectionId\`) REFERENCES \`image_sections\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

}
