import { MigrationInterface, QueryRunner } from "typeorm";

export class AlignSchemaBeforeClubMeetingRecurrenceWindow1788694137463 implements MigrationInterface {
    name = 'AlignSchemaBeforeClubMeetingRecurrenceWindow1788694137463'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`feature_flags\` CHANGE \`environment\` \`target_roles\` varchar(50) NULL`);
        await queryRunner.query(`CREATE TABLE \`email_verification_tokens\` (\`id\` varchar(36) NOT NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`tokenHash\` varchar(64) NOT NULL, \`expiresAt\` datetime NOT NULL, \`userId\` varchar(255) NOT NULL, UNIQUE INDEX \`IDX_90489f8f3368c45f461e90efbe\` (\`tokenHash\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`ALTER TABLE \`events\` ADD \`audience\` enum ('all', 'teachers', 'coordinators') NOT NULL DEFAULT 'all'`);
        await queryRunner.query(`ALTER TABLE \`events\` ADD \`eventType\` enum ('visit', 'meeting', 'custom') NULL DEFAULT 'custom'`);
        await queryRunner.query(`ALTER TABLE \`events\` ADD \`public\` tinyint NOT NULL DEFAULT 1`);
        await queryRunner.query(`ALTER TABLE \`events\` ADD \`isRecurring\` tinyint NOT NULL DEFAULT 0`);
        await queryRunner.query(`ALTER TABLE \`events\` ADD \`weekday\` enum ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday') NULL`);
        await queryRunner.query(`ALTER TABLE \`events\` ADD \`time\` time NULL`);
        await queryRunner.query(`ALTER TABLE \`events\` ADD \`club_id\` varchar(255) NULL`);
        await queryRunner.query(`ALTER TABLE \`feature_flags\` DROP COLUMN \`target_roles\``);
        await queryRunner.query(`ALTER TABLE \`feature_flags\` ADD \`target_roles\` json NULL`);
        await queryRunner.query(`CREATE INDEX \`IDX_d54bb512a9336aa807b92d4505\` ON \`events\` (\`club_id\`)`);
        await queryRunner.query(`ALTER TABLE \`email_verification_tokens\` ADD CONSTRAINT \`FK_10f285d038feb767bf7c2da14b3\` FOREIGN KEY (\`userId\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`events\` ADD CONSTRAINT \`FK_d54bb512a9336aa807b92d4505a\` FOREIGN KEY (\`club_id\`) REFERENCES \`clubs\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`events\` DROP FOREIGN KEY \`FK_d54bb512a9336aa807b92d4505a\``);
        await queryRunner.query(`ALTER TABLE \`email_verification_tokens\` DROP FOREIGN KEY \`FK_10f285d038feb767bf7c2da14b3\``);
        await queryRunner.query(`DROP INDEX \`IDX_d54bb512a9336aa807b92d4505\` ON \`events\``);
        await queryRunner.query(`ALTER TABLE \`feature_flags\` DROP COLUMN \`target_roles\``);
        await queryRunner.query(`ALTER TABLE \`feature_flags\` ADD \`target_roles\` varchar(50) NULL`);
        await queryRunner.query(`ALTER TABLE \`events\` DROP COLUMN \`club_id\``);
        await queryRunner.query(`ALTER TABLE \`events\` DROP COLUMN \`time\``);
        await queryRunner.query(`ALTER TABLE \`events\` DROP COLUMN \`weekday\``);
        await queryRunner.query(`ALTER TABLE \`events\` DROP COLUMN \`isRecurring\``);
        await queryRunner.query(`ALTER TABLE \`events\` DROP COLUMN \`public\``);
        await queryRunner.query(`ALTER TABLE \`events\` DROP COLUMN \`eventType\``);
        await queryRunner.query(`ALTER TABLE \`events\` DROP COLUMN \`audience\``);
        await queryRunner.query(`DROP INDEX \`IDX_90489f8f3368c45f461e90efbe\` ON \`email_verification_tokens\``);
        await queryRunner.query(`DROP TABLE \`email_verification_tokens\``);
        await queryRunner.query(`ALTER TABLE \`feature_flags\` CHANGE \`target_roles\` \`environment\` varchar(50) NULL`);
    }

}
