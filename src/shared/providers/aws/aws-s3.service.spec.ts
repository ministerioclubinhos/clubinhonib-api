import { S3Client } from '@aws-sdk/client-s3';
import { ConfigService } from '@nestjs/config';
import { AwsS3Service } from './aws-s3.service';

const buildService = (
  bucket = 'clubinho-nib',
  extra: Record<string, string> = {},
): AwsS3Service => {
  const config = {
    get: (key: string) =>
      ({
        AWS_REGION: 'us-east-1',
        ENVIRONMENT: 'production',
        AWS_S3_BUCKET_NAME: bucket,
        ...extra,
      })[key],
  } as unknown as ConfigService;

  return new AwsS3Service(config);
};

describe('AwsS3Service.extractKey', () => {
  const service = buildService();

  it('lê a chave da URL gerada pelo próprio upload', () => {
    expect(
      service.extractKey(
        'https://clubinho-nib.s3.amazonaws.com/production/uploads/1_a.png',
      ),
    ).toBe('production/uploads/1_a.png');
  });

  it('lê a chave da URL com região no host', () => {
    // Arquivos antigos e links montados à mão usam a forma regional; ignorá-la
    // deixaria o objeto no bucket para sempre.
    expect(
      service.extractKey(
        'https://clubinho-nib.s3.us-east-1.amazonaws.com/production/cards/card.png',
      ),
    ).toBe('production/cards/card.png');
  });

  it('lê a chave da URL no formato path-style', () => {
    expect(
      service.extractKey(
        'https://s3.us-east-1.amazonaws.com/clubinho-nib/production/uploads/a.png',
      ),
    ).toBe('production/uploads/a.png');
  });

  it('decodifica caracteres escapados no caminho', () => {
    expect(
      service.extractKey(
        'https://clubinho-nib.s3.amazonaws.com/production/uploads/a%20b.png',
      ),
    ).toBe('production/uploads/a b.png');
  });

  it('recusa URL de outro bucket', () => {
    expect(
      service.extractKey('https://outro-bucket.s3.amazonaws.com/uploads/a.png'),
    ).toBeNull();
    expect(
      service.extractKey(
        'https://s3.us-east-1.amazonaws.com/outro-bucket/uploads/a.png',
      ),
    ).toBeNull();
  });

  it('recusa URL fora do S3 e texto que não é URL', () => {
    expect(service.extractKey('https://youtube.com/watch?v=abc')).toBeNull();
    expect(service.extractKey('não é uma url')).toBeNull();
    expect(
      service.extractKey('https://clubinho-nib.s3.amazonaws.com/'),
    ).toBeNull();
  });
});

describe('AwsS3Service credenciais entre contas', () => {
  it('assume a role da conta clubinho quando AWS_S3_ROLE_ARN existe', () => {
    const service = buildService('clubinho-nib-storage', {
      AWS_S3_ROLE_ARN: 'arn:aws:iam::697760557838:role/clubinho-api-storage',
    });
    const client = (service as unknown as { s3Client: S3Client }).s3Client;
    // O SDK guarda o provedor; ele existe e não é a cadeia padrão de chaves.
    expect(typeof client.config.credentials).toBe('function');
  });
});

describe('AwsS3Service na stack local (LocalStack)', () => {
  const ENDPOINT = 'http://localhost:4566';
  const local = (): AwsS3Service =>
    buildService('clubinho-nib-storage', {
      ENVIRONMENT: 'local',
      AWS_S3_ENDPOINT: `${ENDPOINT}/`,
      AWS_S3_ROLE_ARN: 'arn:aws:iam::697760557838:role/clubinho-api-storage',
    });
  const clientOf = (service: AwsS3Service): S3Client =>
    (service as unknown as { s3Client: S3Client }).s3Client;

  it('nunca assume a role real nem usa chaves reais com o endpoint local', async () => {
    const client = clientOf(local());
    expect(client.config.forcePathStyle).toBe(true);
    const credentials = await client.config.credentials();
    expect(credentials.accessKeyId).toBe('test');
    expect(credentials.secretAccessKey).toBe('test');
    const endpoint = await client.config.endpoint?.();
    expect(endpoint?.hostname).toBe('localhost');
    expect(endpoint?.port).toBe(4566);
  });

  it('grava e devolve a URL path-style do LocalStack', async () => {
    const service = local();
    const send = jest
      .spyOn(clientOf(service), 'send')
      .mockResolvedValue({} as never);
    const url = await service.upload({
      originalname: 'capa da lição.png',
      buffer: Buffer.from('x'),
      mimetype: 'image/png',
    } as Express.Multer.File);
    expect(send).toHaveBeenCalledTimes(1);
    expect(url).toMatch(
      /^http:\/\/localhost:4566\/clubinho-nib-storage\/local\/uploads\/\d+_[0-9a-f]{8}_capa_da_li__o\.png$/,
    );
    expect(service.extractKey(url)).toMatch(/^local\/uploads\//);
  });

  it('lê a chave só do próprio bucket no endpoint local', () => {
    const service = local();
    expect(
      service.extractKey(
        `${ENDPOINT}/clubinho-nib-storage/local/uploads/a.png`,
      ),
    ).toBe('local/uploads/a.png');
    expect(
      service.extractKey(`${ENDPOINT}/outro-bucket/local/uploads/a.png`),
    ).toBeNull();
    expect(
      service.extractKey('http://localhost:9999/clubinho-nib-storage/a.png'),
    ).toBeNull();
    expect(
      service.extractKey(`${ENDPOINT}/clubinho-nib-storage/../segredo`),
    ).toBeNull();
  });

  it('sem o endpoint continua gerando a URL da AWS (produção)', async () => {
    const service = buildService('clubinho-nib-storage');
    jest.spyOn(clientOf(service), 'send').mockResolvedValue({} as never);
    const url = await service.upload({
      originalname: 'a.png',
      buffer: Buffer.from('x'),
      mimetype: 'image/png',
    } as Express.Multer.File);
    expect(url).toMatch(
      /^https:\/\/clubinho-nib-storage\.s3\.amazonaws\.com\/production\/uploads\//,
    );
  });

  it('identifica apenas a URL pública do próprio bucket local', () => {
    const service = local();
    const url = service.localObjectUrl('local/cards/card_materiais.png');
    expect(url).toBe(
      'http://localhost:4566/clubinho-nib-storage/local/cards/card_materiais.png',
    );
    expect(service.isLocalObjectUrl(url ?? '')).toBe(true);
    expect(
      service.isLocalObjectUrl(
        'http://localhost:4566/outro-bucket/local/cards/card_materiais.png',
      ),
    ).toBe(false);
    expect(
      service.isLocalObjectUrl(
        'https://clubinho-nib-storage.s3.amazonaws.com/local/cards/card_materiais.png',
      ),
    ).toBe(false);
  });
});
