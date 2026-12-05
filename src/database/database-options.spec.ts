import { ConfigService } from '@nestjs/config';

import { buildDatabaseOptions } from './database-options';

describe('buildDatabaseOptions', () => {
  it('nunca sincroniza o schema, nem com DB_SYNCHRONIZE ligado no ambiente', () => {
    const config = new ConfigService({ DB_SYNCHRONIZE: 'true' });
    expect(buildDatabaseOptions(config).synchronize).toBe(false);
  });

  it('nunca roda migration ao subir a aplicação', () => {
    expect(buildDatabaseOptions(new ConfigService({})).migrationsRun).toBe(
      false,
    );
  });

  it('usa os valores de conexão do ambiente', () => {
    const config = new ConfigService({
      DB_HOST: 'mysql',
      DB_PORT: 3307,
      DB_USERNAME: 'app',
      DB_PASSWORD: 'segredo',
      DB_NAME: 'clubinho',
    });
    expect(buildDatabaseOptions(config)).toMatchObject({
      type: 'mysql',
      host: 'mysql',
      port: 3307,
      username: 'app',
      password: 'segredo',
      database: 'clubinho',
    });
  });
});
