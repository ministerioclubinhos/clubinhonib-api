import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { fromTemporaryCredentials } from '@aws-sdk/credential-providers';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import {
  S3_ENDPOINT_CONFIG_KEY,
  S3_LOCAL_ENDPOINT_CREDENTIALS,
} from './s3-endpoint.constants';
import {
  buildS3EndpointObjectUrl,
  extractS3EndpointKey,
  normalizeS3Endpoint,
} from './s3-endpoint.utils';

@Injectable()
export class AwsS3Service {
  private readonly logger = new Logger(AwsS3Service.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly region: string;
  private readonly environment: string;
  /** LocalStack origin on the local stack; `null` in production. */
  private readonly endpoint: string | null;

  constructor(private readonly configService: ConfigService) {
    this.region = this.configService.get<string>('AWS_REGION') || 'us-east-2';
    this.environment = this.configService.get<string>('ENVIRONMENT') ?? '';

    this.bucketName =
      this.configService.get<string>('AWS_S3_BUCKET_NAME') || '';
    if (!this.bucketName) {
      this.logger.error('AWS_S3_BUCKET_NAME not defined');
    }

    // Sem chaves de acesso: o bucket é da conta clubinho e a API roda na
    // conta-aws. Quem chama (role da instância em produção, o usuário do perfil
    // padrão em desenvolvimento) assume a role da conta clubinho, com
    // credenciais temporárias renovadas pelo SDK. Sem a role configurada, cai
    // na cadeia padrão (útil para testes e para a mesma conta).
    this.endpoint = normalizeS3Endpoint(
      this.configService.get<string>(S3_ENDPOINT_CONFIG_KEY),
    );
    if (this.endpoint) {
      // Local stack: LocalStack only, never a real key or role.
      this.s3Client = new S3Client({
        region: this.region,
        endpoint: this.endpoint,
        forcePathStyle: true,
        credentials: { ...S3_LOCAL_ENDPOINT_CREDENTIALS },
      });
      return;
    }

    const roleArn = this.configService.get<string>('AWS_S3_ROLE_ARN');
    this.s3Client = new S3Client({
      region: this.region,
      ...(roleArn
        ? {
            credentials: fromTemporaryCredentials({
              params: {
                RoleArn: roleArn,
                RoleSessionName: 'clubinho-api-storage',
                DurationSeconds: 3600,
              },
              clientConfig: { region: this.region },
            }),
          }
        : {}),
    });
  }

  /** Public URL of an object of this bucket. */
  private objectUrl(key: string): string {
    return (
      this.localObjectUrl(key) ??
      `https://${this.bucketName}.s3.amazonaws.com/${key}`
    );
  }

  /** URL pública de um objeto preparado para a stack com endpoint próprio. */
  localObjectUrl(key: string): string | null {
    return this.endpoint
      ? buildS3EndpointObjectUrl(this.endpoint, this.bucketName, key)
      : null;
  }

  isLocalObjectUrl(url: string): boolean {
    return Boolean(extractS3EndpointKey(url, this.endpoint, this.bucketName));
  }

  async upload(file: Express.Multer.File): Promise<string> {
    const sanitizedFilename = file.originalname.replace(
      /[^a-zA-Z0-9.\-_]/g,
      '_',
    );

    // O sufixo aleatório evita que dois envios do mesmo arquivo no mesmo
    // milissegundo gerem a mesma chave: o segundo sobrescreveria o primeiro e
    // deixaria a mídia já gravada apontando para um objeto trocado.
    const key = `${this.environment}/uploads/${Date.now()}_${randomUUID().slice(0, 8)}_${sanitizedFilename}`;
    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
    });

    try {
      await this.s3Client.send(command);
      return this.objectUrl(key);
    } catch (err: unknown) {
      const error = err as Error;
      this.logger.error(`Error uploading to S3: ${error.message}`);
      throw new Error('Error uploading to S3');
    }
  }

  /**
   * Chave do objeto dentro do bucket. Aceita as duas formas de URL do S3
   * — `bucket.s3[.regiao].amazonaws.com/chave` e
   * `s3.regiao.amazonaws.com/bucket/chave` — porque só a primeira é gerada
   * aqui: comparar apenas com ela deixaria arquivos antigos sem apagar.
   * Na stack local aceita também `endpoint/bucket/chave` do LocalStack.
   * Devolve `null` para uma URL de outro bucket ou de outro domínio.
   */
  extractKey(url: string): string | null {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return null;
    }

    const endpointKey = extractS3EndpointKey(
      url,
      this.endpoint,
      this.bucketName,
    );
    if (endpointKey) return endpointKey;

    if (!parsed.hostname.endsWith('.amazonaws.com')) return null;

    const path = decodeURIComponent(parsed.pathname).replace(/^\//, '');
    if (!path) return null;

    // Virtual-hosted: o bucket é o primeiro rótulo do host.
    if (parsed.hostname.startsWith(`${this.bucketName}.s3`)) return path;

    // Path-style: o bucket é o primeiro segmento do caminho.
    const prefix = `${this.bucketName}/`;
    if (parsed.hostname.startsWith('s3.') && path.startsWith(prefix)) {
      return path.slice(prefix.length) || null;
    }

    return null;
  }

  async delete(url: string): Promise<void> {
    const key = this.extractKey(url);
    if (!key) {
      this.logger.warn(
        `Objeto não removido: a URL não aponta para o bucket ${this.bucketName} — ${url}`,
      );
      return;
    }

    const command = new DeleteObjectCommand({
      Bucket: this.bucketName,
      Key: key,
    });

    try {
      await this.s3Client.send(command);
      this.logger.debug(`Objeto removido do S3: ${key}`);
    } catch (err: unknown) {
      const error = err instanceof Error ? err : new Error(String(err));
      // A remoção não derruba a operação de quem chamou: o registro fica no
      // log para que o objeto órfão possa ser encontrado depois.
      this.logger.error(
        `ÓRFÃO NO S3: falha ao remover a chave ${key} — ${error.message}`,
      );
    }
  }

  /** Downloads only objects owned by this bucket, with a hard byte ceiling. */
  async downloadOwned(url: string, maxBytes: number): Promise<Buffer> {
    const key = this.extractKey(url);
    if (!key) throw new Error('Arquivo fora do bucket autorizado.');
    const result = await this.s3Client.send(
      new GetObjectCommand({ Bucket: this.bucketName, Key: key }),
    );
    if (!result.Body || (result.ContentLength ?? 0) > maxBytes)
      throw new Error('Arquivo excede o limite de leitura.');
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of result.Body as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > maxBytes)
        throw new Error('Arquivo excede o limite de leitura.');
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
}
