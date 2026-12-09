import { Injectable, Logger } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import {
  AppException,
  AppInternalException,
  ErrorCode,
} from 'src/shared/exceptions';
import { DeleteRouteService } from 'src/modules/routes/services/delete-route.service';
import { AwsS3Service } from 'src/shared/providers/aws/aws-s3.service';
import { MediaItemProcessor } from 'src/shared/media/media-item-processor';
import { MeditationRepository } from '../repositories/meditation.repository';
import { GetMeditationService } from './get-meditation.service';
import { MEDITATION_ENTITY_TYPE } from '../constants';

@Injectable()
export class DeleteMeditationService {
  private readonly logger = new Logger(DeleteMeditationService.name);

  constructor(
    private readonly meditationRepo: MeditationRepository,
    private readonly getService: GetMeditationService,
    private readonly s3Service: AwsS3Service,
    private readonly deleteRouteService: DeleteRouteService,
    private readonly mediaItemProcessor: MediaItemProcessor,
  ) {}

  async remove(id: string): Promise<void> {
    const meditation = await this.getService.findEntityOrFail(id);

    try {
      const urls = await this.meditationRepo.runInTransaction(
        async (manager: EntityManager) => {
          const files =
            await this.mediaItemProcessor.removeTargetUploadsInTransaction(
              manager,
              id,
              MEDITATION_ENTITY_TYPE,
            );
          await this.meditationRepo.removeMeditation(meditation, manager);
          await this.deleteRouteService.removePageRoute(
            manager,
            undefined,
            MEDITATION_ENTITY_TYPE,
            id,
          );
          return files;
        },
      );
      await this.mediaItemProcessor.discardUnreferencedUploads(urls, (url) =>
        this.s3Service.delete(url),
      );

      this.logger.log(`Meditação removida. ID=${id}`);
    } catch (error: unknown) {
      this.logger.error(
        `Erro ao remover meditação. ID=${id}`,
        error instanceof Error ? error.stack : undefined,
      );

      if (error instanceof AppException) throw error;
      throw new AppInternalException(
        ErrorCode.INTERNAL_ERROR,
        'Erro inesperado ao remover meditação.',
        error as Error,
      );
    }
  }
}
