import { Inject, Injectable, Logger } from '@nestjs/common';
import { CreateInboxService } from 'src/modules/notifications/services/create-inbox.service';
import { NotificationType as Notice } from 'src/modules/notifications/types';
import { validateClubinhoMedia } from '../media-validation';
import { AwsS3Service } from 'src/shared/providers/aws/aws-s3.service';
import { MediaItemProcessor } from 'src/shared/media/media-item-processor';
import { S3UploadTracker } from 'src/shared/media/s3-upload-tracker';
import { MediaTargetType } from 'src/shared/media/media-target-type.enum';
import { ImageSectionRepository } from '../repository/image-section.repository';
import { CreateImageSectionDto } from '../dto/create-image-section.dto';
import { MediaItemEntity } from 'src/shared/media/media-item/media-item.entity';
import { ImageSectionResponseDto } from '../dto/image-section-response.dto';
import { toImageSectionResponse } from '../mappers';
import { NotificationService } from 'src/shared/providers/notification/notification.service';
import { UploadedFilesDict, ImageSectionAuthorInput } from '../types';
import {
  AppInternalException,
  ErrorCode,
  logRequestFailure,
} from 'src/shared/exceptions';

@Injectable()
export class ImageSectionCreateService {
  @Inject(CreateInboxService) private readonly inbox: CreateInboxService;
  private readonly logger = new Logger(ImageSectionCreateService.name);

  constructor(
    private readonly awsS3Service: AwsS3Service,
    private readonly mediaItemProcessor: MediaItemProcessor,
    private readonly imageSectionRepository: ImageSectionRepository,
    private readonly notificationService: NotificationService,
  ) {}

  /**
   * Registra as fotos enviadas por um clubinho.
   *
   * Elas nascem sem página e fora do ar: entram na fila e a administração
   * decide o que vai para o feed. Os administradores são avisados na hora.
   */
  async createSection(
    dto: CreateImageSectionDto,
    filesDict: UploadedFilesDict,
    author?: ImageSectionAuthorInput,
  ): Promise<ImageSectionResponseDto> {
    this.logger.log(
      '🚀 Iniciando criação de seção órfã (sem página associada)',
    );

    // Os arquivos sobem antes do commit e sobrevivem ao rollback: o rastreador
    // permite apagá-los do bucket quando a criação falha.
    const uploads = new S3UploadTracker((file: Express.Multer.File) =>
      this.awsS3Service.upload(file),
    );

    try {
      validateClubinhoMedia(dto.mediaItems, filesDict);
      const uploadedUrls = new Map<string, string>();
      for (const file of Object.values(filesDict)) {
        uploadedUrls.set(file.fieldname, await uploads.upload(file));
      }
      // A transação é aberta pelo repositório; aqui só se decide o que entra
      // nela. O rollback acontece sozinho quando o bloco lança.
      const { savedSection, mediaItems } =
        await this.imageSectionRepository.runInTransaction(async (manager) => {
          const section = await this.imageSectionRepository.createInTransaction(
            manager,
            {
              caption: dto.caption,
              description: dto.description,
              // Nasce fora do ar; publicar é decisão da administração.
              public: false,
              page: null,
              author: author?.userId ? { id: author.userId } : null,
            },
          );

          const media: MediaItemEntity[] = [];
          for (const item of dto.mediaItems) {
            const prepared = this.mediaItemProcessor.buildBaseMediaItem(
              item,
              section.id,
              MediaTargetType.ImagesPage,
            );
            const file = item.fieldKey ? filesDict[item.fieldKey] : undefined;
            if (file) {
              prepared.url = uploadedUrls.get(file.fieldname)!;
              prepared.originalName = file.originalname;
              prepared.size = file.size;
              prepared.isLocalFile = true;
            }
            media.push(
              await this.mediaItemProcessor.saveMediaItemInTransaction(
                manager,
                prepared,
              ),
            );
          }

          await this.inbox?.publish(
            {
              type: Notice.FEED_PHOTO_PENDING,
              key: section.id,
              actorId: author?.userId,
            },
            manager,
          );
          return { savedSection: section, mediaItems: media };
        });

      this.logger.log(`Publicação de fotos criada. ID=${savedSection.id}`);

      // O aviso nunca derruba o envio: as fotos já estão na fila.
      await this.notificationService.notifyNewImageShared(
        {
          caption: savedSection.caption,
          description: savedSection.description,
          createdAt: savedSection.createdAt,
        },
        author,
      );

      return toImageSectionResponse(savedSection, mediaItems);
    } catch (error: unknown) {
      await this.mediaItemProcessor.discardUnreferencedUploads(
        uploads.uploadedUrls,
        (url: string) => this.awsS3Service.delete(url),
      );

      const errStack = error instanceof Error ? error.stack : undefined;
      logRequestFailure(this.logger, error, 'Erro ao criar seção', errStack);
      const hasCode = error && typeof error === 'object' && 'code' in error;
      if (hasCode) throw error as unknown as Error;
      throw new AppInternalException(
        ErrorCode.SECTION_CREATE_ERROR,
        'Erro ao criar a seção',
        error as Error,
      );
    }
  }
}
