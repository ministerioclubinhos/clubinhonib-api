import { Inject, Injectable, Logger } from '@nestjs/common';
import { CreateInboxService } from 'src/modules/notifications/services/create-inbox.service';
import { NotificationType as Notice } from 'src/modules/notifications/types';
import {
  AppNotFoundException,
  AppInternalException,
  ErrorCode,
  logRequestFailure,
} from 'src/shared/exceptions';
import { AwsS3Service } from 'src/shared/providers/aws/aws-s3.service';
import { MediaItemProcessor } from 'src/shared/media/media-item-processor';
import { MediaTargetType } from 'src/shared/media/media-target-type.enum';
import { ImageSectionRepository } from '../repository/image-section.repository';

@Injectable()
export class ImageSectionDeleteService {
  @Inject(CreateInboxService) private readonly inbox: CreateInboxService;
  private readonly logger = new Logger(ImageSectionDeleteService.name);

  constructor(
    private readonly sectionRepository: ImageSectionRepository,
    private readonly mediaItemProcessor: MediaItemProcessor,
    private readonly awsS3Service: AwsS3Service,
  ) {}

  async deleteSection(id: string): Promise<void> {
    try {
      this.logger.debug(`🔍 Buscando seção com ID: ${id}`);
      const section = await this.sectionRepository.findById(id);

      if (!section) {
        this.logger.warn(`⚠️ Seção com id=${id} não encontrada`);
        throw new AppNotFoundException(
          ErrorCode.RESOURCE_NOT_FOUND,
          `Seção com id=${id} não encontrada`,
        );
      }

      // Linhas de mídia e seção saem na mesma transação; os arquivos só são
      // descartados do S3 depois do commit. Antes, o S3 era apagado primeiro:
      // se o DELETE falhasse, a publicação ficava com fotos quebradas.
      const uploadedUrls = await this.sectionRepository.runInTransaction(
        async (manager) => {
          const urls =
            await this.mediaItemProcessor.removeTargetUploadsInTransaction(
              manager,
              section.id,
              MediaTargetType.ImagesPage,
            );
          await this.inbox?.close(Notice.FEED_PHOTO_PENDING, id, manager);
          if (!section.page && section.author?.id)
            await this.inbox?.publish(
              {
                type: Notice.FEED_PHOTO_REJECTED,
                key: id,
                userId: section.author.id,
              },
              manager,
            );
          await this.sectionRepository.removeInTransaction(manager, section);
          return urls;
        },
      );

      await this.mediaItemProcessor.discardUnreferencedUploads(
        uploadedUrls,
        (url: string) => this.awsS3Service.delete(url),
      );

      this.logger.debug(`✅ Seção removida com sucesso: ID=${id}`);
    } catch (error: unknown) {
      const errStack = error instanceof Error ? error.stack : undefined;
      logRequestFailure(
        this.logger,
        error,

        'Erro ao remover a seção. Rollback executado.',
        errStack,
      );
      const hasCode = error && typeof error === 'object' && 'code' in error;
      if (hasCode) throw error as unknown as Error;
      throw new AppInternalException(
        ErrorCode.SECTION_DELETE_ERROR,
        'Erro ao remover a seção',
        error as Error,
      );
    }
  }
}
