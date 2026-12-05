import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Pré-requisitos do banco de produção, que o TypeORM não consegue gerar.
 *
 * 1. Collation: o banco de produção tem padrão `utf8mb4_unicode_ci`, mas todas
 *    as tabelas existentes são `utf8mb4_0900_ai_ci`. Tabela nova herda a do
 *    banco, e qualquer FK dela para uma tabela antiga falha com
 *    ER_FK_INCOMPATIBLE_COLUMNS. Mudar o padrão do banco só afeta tabelas novas.
 * 2. `events.date`: em produção é DATE e nas entidades é varchar(255). O CLI
 *    trocaria a coluna (DROP + ADD) e apagaria as datas; o MODIFY converte
 *    preservando o valor ('YYYY-MM-DD').
 *
 * Ambos são idempotentes: em bancos que já estão assim (desenvolvimento), não
 * mudam nada.
 */
export class ProductionPrerequisites1788000000001 implements MigrationInterface {
  name = 'ProductionPrerequisites1788000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const database = await queryRunner.getCurrentDatabase();
    await queryRunner.query(
      `ALTER DATABASE \`${database}\` COLLATE utf8mb4_0900_ai_ci`,
    );
    await queryRunner.query(
      `ALTER TABLE \`events\` MODIFY \`date\` varchar(255) NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const database = await queryRunner.getCurrentDatabase();
    await queryRunner.query(`ALTER TABLE \`events\` MODIFY \`date\` date NOT NULL`);
    await queryRunner.query(
      `ALTER DATABASE \`${database}\` COLLATE utf8mb4_unicode_ci`,
    );
  }
}
