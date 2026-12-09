import { Injectable, Logger } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import {
  AppException,
  AppInternalException,
  ErrorCode,
} from 'src/shared/exceptions';
import { AwsS3Service } from 'src/shared/providers/aws/aws-s3.service';
import { DeleteRouteService } from 'src/modules/routes/services/delete-route.service';
import { MediaItemProcessor } from 'src/shared/media/media-item-processor';
import { WeekMaterialsPageRepository } from '../repositories/week-material-page.repository';
import { WeekMaterialsPageGetService } from './get-week-material.service';
import { WEEK_MATERIAL_ENTITY_TYPE } from '../constants';

@Injectable()
export class WeekMaterialsPageRemoveService {
  private readonly logger = new Logger(WeekMaterialsPageRemoveService.name);

  constructor(
    private readonly pageRepo: WeekMaterialsPageRepository,
    private readonly getService: WeekMaterialsPageGetService,
    private readonly s3: AwsS3Service,
    private readonly deleteRouteService: DeleteRouteService,
    private readonly mediaItemProcessor: MediaItemProcessor,
  ) {}

  async removeWeekMaterial(id: string): Promise<void> {
    const page = await this.getService.findOnePage(id);
    const routeId = page.route?.id;

    try {
      const urls = await this.pageRepo.runInTransaction(
        async (manager: EntityManager) => {
          const files =
            await this.mediaItemProcessor.removeTargetUploadsInTransaction(
              manager,
              id,
              WEEK_MATERIAL_ENTITY_TYPE,
            );
          await this.pageRepo.removePage(page, manager);
          await this.deleteRouteService.removePageRoute(
            manager,
            routeId,
            WEEK_MATERIAL_ENTITY_TYPE,
            id,
          );
          return files;
        },
      );
      await this.mediaItemProcessor.discardUnreferencedUploads(urls, (url) =>
        this.s3.delete(url),
      );

      this.logger.log(`Página de materiais removida. ID=${id}`);
    } catch (error: unknown) {
      this.logger.error(
        `Erro ao remover página de materiais. ID=${id}`,
        error instanceof Error ? error.stack : undefined,
      );

      if (error instanceof AppException) throw error;
      throw new AppInternalException(
        ErrorCode.PAGE_DELETE_ERROR,
        'Erro ao remover a página de materiais.',
        error as Error,
      );
    }
  }
}
