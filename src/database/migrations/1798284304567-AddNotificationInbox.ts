import { MigrationInterface, QueryRunner } from "typeorm";

export class AddNotificationInbox1798284304567 implements MigrationInterface {
    name = 'AddNotificationInbox1798284304567'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE \`inbox_notifications\` (\`id\` varchar(36) NOT NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`recipientId\` varchar(36) NOT NULL, \`type\` varchar(48) NOT NULL, \`eventKey\` varchar(160) NOT NULL, \`requiredRole\` varchar(20) NULL, \`clubId\` varchar(36) NULL, \`targetId\` varchar(36) NULL, \`stage\` varchar(80) NULL, \`detail\` text NULL, \`silent\` tinyint NOT NULL DEFAULT 0, \`readAt\` datetime(6) NULL, INDEX \`IDX_4b6ba8546d4abe40e3b68b657d\` (\`type\`, \`eventKey\`), INDEX \`IDX_32f9dab6e4382c643d3c665057\` (\`recipientId\`, \`createdAt\`, \`id\`), INDEX \`IDX_bc81ef6a8ce6106f9901455fb5\` (\`recipientId\`, \`readAt\`, \`createdAt\`, \`id\`), UNIQUE INDEX \`IDX_9e4b34d05b146b7da772928812\` (\`recipientId\`, \`type\`, \`eventKey\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`ALTER TABLE \`push_deliveries\` ADD \`inboxId\` varchar(36) NULL`);
        await queryRunner.query(`ALTER TABLE \`push_deliveries\` DROP FOREIGN KEY \`FK_10eb35b609bf3b5f2f04071c65f\``);
        await queryRunner.query(`DROP INDEX \`IDX_5210a49ed4f1a51b0e7ac57a05\` ON \`push_deliveries\``);
        await queryRunner.query(`ALTER TABLE \`push_deliveries\` CHANGE \`noticeId\` \`noticeId\` varchar(36) NULL`);
        await queryRunner.query(`CREATE UNIQUE INDEX \`IDX_5210a49ed4f1a51b0e7ac57a05\` ON \`push_deliveries\` (\`noticeId\`, \`subscriptionId\`)`);
        await queryRunner.query(`CREATE UNIQUE INDEX \`IDX_33f6a99abf14cefb35356440d8\` ON \`push_deliveries\` (\`inboxId\`, \`subscriptionId\`)`);
        await queryRunner.query(`ALTER TABLE \`inbox_notifications\` ADD CONSTRAINT \`FK_dbc0750825cb4a4b181f5863713\` FOREIGN KEY (\`recipientId\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`push_deliveries\` ADD CONSTRAINT \`FK_b23060efa867dd39ce9290fe2e2\` FOREIGN KEY (\`inboxId\`) REFERENCES \`inbox_notifications\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`push_deliveries\` ADD CONSTRAINT \`FK_10eb35b609bf3b5f2f04071c65f\` FOREIGN KEY (\`noticeId\`) REFERENCES \`feed_photo_comment_notifications\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`push_deliveries\` DROP FOREIGN KEY \`FK_10eb35b609bf3b5f2f04071c65f\``);
        await queryRunner.query(`ALTER TABLE \`push_deliveries\` DROP FOREIGN KEY \`FK_b23060efa867dd39ce9290fe2e2\``);
        await queryRunner.query(`ALTER TABLE \`inbox_notifications\` DROP FOREIGN KEY \`FK_dbc0750825cb4a4b181f5863713\``);
        await queryRunner.query(`DROP INDEX \`IDX_33f6a99abf14cefb35356440d8\` ON \`push_deliveries\``);
        await queryRunner.query(`DROP INDEX \`IDX_5210a49ed4f1a51b0e7ac57a05\` ON \`push_deliveries\``);
        await queryRunner.query(`ALTER TABLE \`push_deliveries\` CHANGE \`noticeId\` \`noticeId\` varchar(36) NOT NULL`);
        await queryRunner.query(`CREATE UNIQUE INDEX \`IDX_5210a49ed4f1a51b0e7ac57a05\` ON \`push_deliveries\` (\`noticeId\`, \`subscriptionId\`)`);
        await queryRunner.query(`ALTER TABLE \`push_deliveries\` ADD CONSTRAINT \`FK_10eb35b609bf3b5f2f04071c65f\` FOREIGN KEY (\`noticeId\`) REFERENCES \`feed_photo_comment_notifications\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`push_deliveries\` DROP COLUMN \`inboxId\``);
        await queryRunner.query(`DROP INDEX \`IDX_9e4b34d05b146b7da772928812\` ON \`inbox_notifications\``);
        await queryRunner.query(`DROP INDEX \`IDX_bc81ef6a8ce6106f9901455fb5\` ON \`inbox_notifications\``);
        await queryRunner.query(`DROP INDEX \`IDX_32f9dab6e4382c643d3c665057\` ON \`inbox_notifications\``);
        await queryRunner.query(`DROP INDEX \`IDX_4b6ba8546d4abe40e3b68b657d\` ON \`inbox_notifications\``);
        await queryRunner.query(`DROP TABLE \`inbox_notifications\``);
    }

}
