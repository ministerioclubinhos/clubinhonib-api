import { ConfigService } from '@nestjs/config';

import { DATABASE_ENTITIES } from './entities';

/**
 * Opções de conexão da aplicação.
 *
 * O schema só muda por migration gerada pelo CLI do TypeORM e aplicada de
 * forma explícita no deploy. `synchronize` é sempre `false` e não existe
 * variável de ambiente que o ligue: foi o `synchronize` que deixou produção e
 * desenvolvimento com schemas diferentes sem ninguém perceber. Do mesmo modo, a
 * aplicação nunca roda migration ao subir (`migrationsRun: false`).
 */
export function buildDatabaseOptions(config: ConfigService) {
  return {
    type: 'mysql' as const,
    host: config.get<string>('DB_HOST', 'localhost'),
    port: config.get<number>('DB_PORT', 3306),
    username: config.get<string>('DB_USERNAME', 'root'),
    password: config.get<string>('DB_PASSWORD', ''),
    database: config.get<string>('DB_NAME', 'test'),
    entities: DATABASE_ENTITIES,
    synchronize: false as const,
    migrationsRun: false as const,
  };
}
