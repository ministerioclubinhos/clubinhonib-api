import { MigrationInterface, QueryRunner } from "typeorm";

export class AddNotificationPush1798231349594 implements MigrationInterface {
    name = 'AddNotificationPush1798231349594'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE \`push_subscriptions\` (\`id\` varchar(36) NOT NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`userId\` varchar(36) NOT NULL, \`endpointHash\` varchar(64) NOT NULL, \`endpoint\` text NOT NULL, \`p256dh\` varchar(255) NOT NULL, \`auth\` varchar(255) NOT NULL, \`applicationKey\` varchar(255) NOT NULL, \`expiresAt\` datetime NOT NULL, INDEX \`IDX_268f652c65bc20cfa676f7251e\` (\`userId\`, \`expiresAt\`), UNIQUE INDEX \`IDX_0c6f734aadee4deb6b7868e08d\` (\`endpointHash\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`CREATE TABLE \`push_deliveries\` (\`id\` varchar(36) NOT NULL, \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`noticeId\` varchar(36) NOT NULL, \`subscriptionId\` varchar(36) NOT NULL, \`state\` varchar(255) NOT NULL DEFAULT 'pending', \`attempts\` int NOT NULL DEFAULT '0', \`nextAttempt\` datetime NOT NULL, INDEX \`IDX_c989d73c07c571a0516a686ace\` (\`state\`, \`nextAttempt\`), UNIQUE INDEX \`IDX_5210a49ed4f1a51b0e7ac57a05\` (\`noticeId\`, \`subscriptionId\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`);
        await queryRunner.query(`ALTER TABLE \`push_subscriptions\` ADD CONSTRAINT \`FK_4cc061875e9eecc311a94b3e431\` FOREIGN KEY (\`userId\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`push_deliveries\` ADD CONSTRAINT \`FK_10eb35b609bf3b5f2f04071c65f\` FOREIGN KEY (\`noticeId\`) REFERENCES \`feed_photo_comment_notifications\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE \`push_deliveries\` ADD CONSTRAINT \`FK_76d2c560be5c56eeb1e02155a59\` FOREIGN KEY (\`subscriptionId\`) REFERENCES \`push_subscriptions\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`push_deliveries\` DROP FOREIGN KEY \`FK_76d2c560be5c56eeb1e02155a59\``);
        await queryRunner.query(`ALTER TABLE \`push_deliveries\` DROP FOREIGN KEY \`FK_10eb35b609bf3b5f2f04071c65f\``);
        await queryRunner.query(`ALTER TABLE \`push_subscriptions\` DROP FOREIGN KEY \`FK_4cc061875e9eecc311a94b3e431\``);
        await queryRunner.query(`DROP INDEX \`IDX_5210a49ed4f1a51b0e7ac57a05\` ON \`push_deliveries\``);
        await queryRunner.query(`DROP INDEX \`IDX_c989d73c07c571a0516a686ace\` ON \`push_deliveries\``);
        await queryRunner.query(`DROP TABLE \`push_deliveries\``);
        await queryRunner.query(`DROP INDEX \`IDX_0c6f734aadee4deb6b7868e08d\` ON \`push_subscriptions\``);
        await queryRunner.query(`DROP INDEX \`IDX_268f652c65bc20cfa676f7251e\` ON \`push_subscriptions\``);
        await queryRunner.query(`DROP TABLE \`push_subscriptions\``);
    }

}
