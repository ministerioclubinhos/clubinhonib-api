import { Test } from '@nestjs/testing';
import { EntityManager } from 'typeorm';
import { DeleteRouteService } from 'src/modules/routes/services/delete-route.service';
import { RouteType } from 'src/modules/routes/route-page.entity';
import {
  AppInternalException,
  AppNotFoundException,
  ErrorCode,
} from 'src/shared/exceptions';
import { AwsS3Service } from 'src/shared/providers/aws/aws-s3.service';
import { MediaItemProcessor } from 'src/shared/media/media-item-processor';
import { WeekMaterialsPageRepository } from '../repositories/week-material-page.repository';
import { WeekMaterialsPageEntity } from '../entities/week-material-page.entity';
import { WeekMaterialsPageGetService } from './get-week-material.service';
import { WeekMaterialsPageRemoveService } from './delete-week-material.service';

const buildPage = (
  overrides: Partial<WeekMaterialsPageEntity> = {},
): WeekMaterialsPageEntity =>
  Object.assign(new WeekMaterialsPageEntity(), {
    id: 'page-id',
    title: 'Semana 1',
    subtitle: 'Tema',
    description: 'Descrição',
    currentWeek: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    route: {
      id: 'route-id',
      path: 'materiais_semanal_semana_1',
      title: 'Semana 1',
      subtitle: 'Tema',
      description: 'Descrição',
      type: RouteType.PAGE,
      public: true,
    },
    ...overrides,
  });

describe('WeekMaterialsPageRemoveService', () => {
  const manager = {} as EntityManager;
  // A transação passou a ser aberta pelo repositório: o caso de uso entrega
  // o bloco de escritas e não conhece mais `DataSource`.
  const pageRepo = {
    runInTransaction: jest.fn((run: (m: EntityManager) => Promise<unknown>) =>
      run(manager),
    ),
    removePage: jest.fn(),
  };
  const getService = { findOnePage: jest.fn() };
  const s3 = { delete: jest.fn() };
  const deleteRouteService = {
    removePageRoute: jest.fn(),
  };
  const mediaItemProcessor = {
    removeTargetUploadsInTransaction: jest.fn(),
    discardUnreferencedUploads: jest.fn(),
  };

  let service: WeekMaterialsPageRemoveService;

  beforeEach(async () => {
    jest.clearAllMocks();

    getService.findOnePage.mockResolvedValue(buildPage());
    mediaItemProcessor.removeTargetUploadsInTransaction.mockResolvedValue([]);

    const moduleRef = await Test.createTestingModule({
      providers: [
        WeekMaterialsPageRemoveService,
        { provide: WeekMaterialsPageRepository, useValue: pageRepo },
        { provide: WeekMaterialsPageGetService, useValue: getService },
        { provide: AwsS3Service, useValue: s3 },
        { provide: DeleteRouteService, useValue: deleteRouteService },
        { provide: MediaItemProcessor, useValue: mediaItemProcessor },
      ],
    }).compile();

    service = moduleRef.get(WeekMaterialsPageRemoveService);
  });

  it('removes media, page and route', async () => {
    const url = 'https://s3/file.mp4';
    mediaItemProcessor.removeTargetUploadsInTransaction.mockResolvedValue([
      url,
    ]);

    await service.removeWeekMaterial('page-id');

    expect(
      mediaItemProcessor.removeTargetUploadsInTransaction,
    ).toHaveBeenCalledWith(manager, 'page-id', 'WeekMaterialsPage');
    expect(mediaItemProcessor.discardUnreferencedUploads).toHaveBeenCalledWith(
      [url],
      expect.any(Function),
    );
    expect(pageRepo.removePage).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'page-id' }),
      manager,
    );
    expect(deleteRouteService.removePageRoute).toHaveBeenCalledWith(
      manager,
      'route-id',
      'WeekMaterialsPage',
      'page-id',
    );
  });

  it('has no S3 candidates when the page has no uploads', async () => {
    await service.removeWeekMaterial('page-id');

    expect(mediaItemProcessor.discardUnreferencedUploads).toHaveBeenCalledWith(
      [],
      expect.any(Function),
    );
    expect(pageRepo.removePage).toHaveBeenCalledTimes(1);
  });

  it('falls back to the entity lookup when the page has no route relation', async () => {
    getService.findOnePage.mockResolvedValue(
      buildPage({ route: undefined as never }),
    );

    await service.removeWeekMaterial('page-id');

    expect(deleteRouteService.removePageRoute).toHaveBeenCalledWith(
      manager,
      undefined,
      'WeekMaterialsPage',
      'page-id',
    );
  });

  it('propagates the not-found error of an unknown page', async () => {
    const notFound = new AppNotFoundException(
      ErrorCode.WEEK_MATERIAL_NOT_FOUND,
      'Página não encontrada',
    );
    getService.findOnePage.mockRejectedValue(notFound);

    await expect(service.removeWeekMaterial('missing')).rejects.toBe(notFound);
  });

  it('wraps an unexpected persistence failure', async () => {
    pageRepo.removePage.mockRejectedValueOnce(new Error('db down'));

    await expect(service.removeWeekMaterial('page-id')).rejects.toBeInstanceOf(
      AppInternalException,
    );
  });

  it('does not discard uploads if deleting the route fails', async () => {
    mediaItemProcessor.removeTargetUploadsInTransaction.mockResolvedValueOnce([
      'https://s3/file.mp4',
    ]);
    deleteRouteService.removePageRoute.mockRejectedValueOnce(
      new Error('route down'),
    );

    await expect(service.removeWeekMaterial('page-id')).rejects.toBeInstanceOf(
      AppInternalException,
    );
    expect(
      mediaItemProcessor.discardUnreferencedUploads,
    ).not.toHaveBeenCalled();
    expect(s3.delete).not.toHaveBeenCalled();
  });
});
