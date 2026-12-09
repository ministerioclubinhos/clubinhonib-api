import { DeleteIdeaAiAssetsService } from '../../ideas-section-ai/services/delete-idea-ai-assets.service';
import { Test } from '@nestjs/testing';
import { EntityManager } from 'typeorm';
import {
  AppInternalException,
  AppNotFoundException,
  AppValidationException,
  ErrorCode,
} from 'src/shared/exceptions';
import { GetRouteService } from 'src/modules/routes/services/get-route.service';
import { UpdateRouteService } from 'src/modules/routes/services/update-route.service';
import { RouteType } from 'src/modules/routes/route-page.entity';
import { AwsS3Service } from 'src/shared/providers/aws/aws-s3.service';
import { MediaItemProcessor } from 'src/shared/media/media-item-processor';
import {
  MediaItemEntity,
  MediaType,
  UploadType,
} from 'src/shared/media/media-item/media-item.entity';
import { IdeasPageRepository } from '../repositories/ideas-page.repository';
import { IdeasPageEntity } from '../entities/ideas-page.entity';
import { IdeasSectionEntity } from '../entities/ideas-section.entity';
import { IdeasPageGetService } from './get-ideas-page.service';
import {
  UpdateIdeasPageDto,
  UpdateIdeasSectionDto,
} from '../dto/update-ideas-page.dto';
import { MediaItemDto } from 'src/shared/share-dto/media-item-dto';
import { IdeasPageUpdateService } from './update-ideas-page.service';

const buildSection = (
  id: string,
  overrides: Partial<IdeasSectionEntity> = {},
): IdeasSectionEntity =>
  Object.assign(new IdeasSectionEntity(), {
    id,
    title: `Seção ${id}`,
    description: '',
    public: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  });

const route = {
  id: 'route-id',
  title: 'Ideias',
  subtitle: '',
  public: false,
  current: false,
  image: '',
  idToFetch: 'page-id',
  path: 'galeria_ideias_ideias',
  entityType: 'IdeasPage',
  description: '',
  entityId: 'page-id',
  type: RouteType.PAGE,
};

const buildPage = (sections: IdeasSectionEntity[] = []): IdeasPageEntity =>
  Object.assign(new IdeasPageEntity(), {
    id: 'page-id',
    title: 'Ideias',
    subtitle: 'Subtítulo atual',
    description: 'Descrição',
    public: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    sections,
    route,
  });

const sectionInput = (
  overrides: Partial<UpdateIdeasSectionDto> = {},
): UpdateIdeasSectionDto => ({
  title: 'Abertura',
  description: 'Materiais',
  medias: [],
  ...overrides,
});

const validDto = (
  overrides: Partial<UpdateIdeasPageDto> = {},
): UpdateIdeasPageDto => ({
  id: 'page-id',
  title: 'Ideias revisadas',
  description: 'Nova descrição',
  sections: [],
  ...overrides,
});

describe('IdeasPageUpdateService', () => {
  const manager = {} as EntityManager;
  // A transação passou a ser aberta pelo repositório: o caso de uso entrega
  // o bloco de escritas e não conhece mais `DataSource`.
  const ideasPageRepository = {
    runInTransaction: jest.fn((run: (m: EntityManager) => Promise<unknown>) =>
      run(manager),
    ),
    updateContent: jest.fn(),
    createSection: jest.fn(),
    saveSection: jest.fn(),
    removeSectionsByIds: jest.fn(),
  };
  const getService = {
    findEntityOrFail: jest.fn(),
    buildResponse: jest.fn(),
  };
  const rotaMockBase = {
    findRouteByEntityId: jest.fn(),
    upsertRouteWithAvailablePath: jest.fn(),
  };
  const getRouteService = rotaMockBase;
  const updateRouteService = rotaMockBase;
  const awsS3Service = { upload: jest.fn(), delete: jest.fn() };
  const mediaItemProcessor = {
    findMediaItemsByTargetInTransaction: jest.fn(),
    deleteMediaItemsByTargetInTransaction: jest.fn(),
    findManyMediaItemsByTargets: jest.fn(),
    findMediaItemsByTarget: jest.fn(),
    deleteMediaItems: jest.fn(),
    deleteMediaItemByIdInTransaction: jest.fn(),
    processMediaItemsPolymorphic: jest.fn(),
    buildBaseMediaItem: jest.fn(),
    saveMediaItemInTransaction: jest.fn(),
    discardUnreferencedUploads: jest.fn(),
  };

  let service: IdeasPageUpdateService;

  beforeEach(async () => {
    jest.resetAllMocks();
    ideasPageRepository.runInTransaction.mockImplementation(
      (run: (m: EntityManager) => Promise<unknown>) => run(manager),
    );
    mediaItemProcessor.findMediaItemsByTargetInTransaction.mockImplementation(
      (_m: EntityManager, id: string, type: string) =>
        mediaItemProcessor.findMediaItemsByTarget(id, type) as Promise<
          MediaItemEntity[]
        >,
    );
    mediaItemProcessor.deleteMediaItemsByTargetInTransaction.mockResolvedValue(
      undefined,
    );

    getService.findEntityOrFail.mockResolvedValue(buildPage());
    getService.buildResponse.mockResolvedValue({ id: 'page-id' });
    getRouteService.findRouteByEntityId.mockResolvedValue(route);
    updateRouteService.upsertRouteWithAvailablePath.mockResolvedValue(route);
    ideasPageRepository.createSection.mockResolvedValue(buildSection('nova'));
    mediaItemProcessor.findManyMediaItemsByTargets.mockResolvedValue([]);
    mediaItemProcessor.findMediaItemsByTarget.mockResolvedValue([]);
    mediaItemProcessor.buildBaseMediaItem.mockImplementation(
      (item: Record<string, unknown>) =>
        Object.assign(new MediaItemEntity(), item),
    );
    mediaItemProcessor.saveMediaItemInTransaction.mockImplementation(
      (_manager: EntityManager, media: MediaItemEntity) =>
        Object.assign(media, { id: media.id ?? 'nova' }),
    );
    mediaItemProcessor.discardUnreferencedUploads.mockImplementation(
      async (urls: string[], remove: (url: string) => Promise<void>) => {
        for (const url of urls) await remove(url);
        return urls.length;
      },
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        {
          provide: DeleteIdeaAiAssetsService,
          useValue: { remove: jest.fn().mockResolvedValue([]) },
        },
        IdeasPageUpdateService,
        { provide: IdeasPageRepository, useValue: ideasPageRepository },
        { provide: IdeasPageGetService, useValue: getService },
        { provide: GetRouteService, useValue: getRouteService },
        { provide: UpdateRouteService, useValue: updateRouteService },
        { provide: AwsS3Service, useValue: awsS3Service },
        { provide: MediaItemProcessor, useValue: mediaItemProcessor },
      ],
    }).compile();

    service = moduleRef.get(IdeasPageUpdateService);
  });

  it('atualiza a página e a rota dentro de uma transação', async () => {
    const result = await service.updateIdeasPage('page-id', validDto(), {});

    expect(ideasPageRepository.runInTransaction).toHaveBeenCalledTimes(1);
    expect(
      updateRouteService.upsertRouteWithAvailablePath,
    ).toHaveBeenCalledWith(
      'route-id',
      expect.objectContaining({ title: 'Ideias revisadas', public: false }),
      'galeria_ideias_',
      manager,
    );
    expect(ideasPageRepository.updateContent).toHaveBeenCalledWith(
      'page-id',
      expect.objectContaining({
        title: 'Ideias revisadas',
        description: 'Nova descrição',
      }),
      manager,
    );
    expect(result).toEqual({ id: 'page-id' });
  });

  it('preserva subtítulo e visibilidade quando o payload os omite', async () => {
    await service.updateIdeasPage('page-id', validDto(), {});

    expect(ideasPageRepository.updateContent).toHaveBeenCalledWith(
      'page-id',
      expect.objectContaining({ subtitle: 'Subtítulo atual', public: false }),
      manager,
    );
  });

  it('remove seções que sumiram do payload, junto das mídias', async () => {
    const dropped = buildSection('dropped');
    getService.findEntityOrFail.mockResolvedValue(buildPage([dropped]));
    const media = Object.assign(new MediaItemEntity(), {
      id: 'm1',
      isLocalFile: true,
      url: 'https://s3/a.png',
    });
    mediaItemProcessor.findMediaItemsByTarget.mockResolvedValue([media]);

    await service.updateIdeasPage('page-id', validDto({ sections: [] }), {});

    expect(
      mediaItemProcessor.deleteMediaItemsByTargetInTransaction,
    ).toHaveBeenCalledWith(manager, 'dropped', 'IdeasSection');
    expect(mediaItemProcessor.discardUnreferencedUploads).toHaveBeenCalledWith(
      ['https://s3/a.png'],
      expect.any(Function),
    );
    expect(ideasPageRepository.removeSectionsByIds).toHaveBeenCalledWith(
      ['dropped'],
      manager,
    );
  });

  it('cria as seções que chegam sem id', async () => {
    await service.updateIdeasPage(
      'page-id',
      validDto({ sections: [sectionInput()] }),
      {},
    );

    expect(ideasPageRepository.createSection).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ title: 'Abertura', public: false }),
      manager,
    );
  });

  it('atualiza a seção existente sem alterar a visibilidade dela', async () => {
    const existing = buildSection('s1', { public: true });
    getService.findEntityOrFail.mockResolvedValue(buildPage([existing]));

    await service.updateIdeasPage(
      'page-id',
      validDto({
        sections: [sectionInput({ id: 's1', title: 'Novo título' })],
      }),
      {},
    );

    expect(ideasPageRepository.saveSection).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 's1',
        title: 'Novo título',
        public: true,
      }),
      manager,
    );
    expect(ideasPageRepository.removeSectionsByIds).not.toHaveBeenCalled();
  });

  it('recusa seção de outra página antes de iniciar escritas', async () => {
    await expect(
      service.updateIdeasPage(
        'page-id',
        validDto({
          sections: [sectionInput({ id: 'de-outra-pagina' })],
        }),
        {},
      ),
    ).rejects.toBeInstanceOf(AppValidationException);
    expect(ideasPageRepository.runInTransaction).not.toHaveBeenCalled();
  });

  it('preserva o arquivo da mídia que não foi trocada', async () => {
    const existing = buildSection('s1');
    getService.findEntityOrFail.mockResolvedValue(buildPage([existing]));

    const storedMedia = Object.assign(new MediaItemEntity(), {
      id: 'm1',
      url: 'https://s3/antiga.png',
      isLocalFile: true,
      originalName: 'antiga.png',
      size: 99,
      mediaType: MediaType.IMAGE,
      uploadType: UploadType.UPLOAD,
    });
    mediaItemProcessor.findMediaItemsByTarget.mockResolvedValue([storedMedia]);

    await service.updateIdeasPage(
      'page-id',
      validDto({
        sections: [
          sectionInput({
            id: 's1',
            medias: [
              {
                id: 'm1',
                title: 'Foto',
                description: '',
                mediaType: MediaType.IMAGE,
                uploadType: UploadType.UPLOAD,
                isLocalFile: true,
                url: 'https://s3/antiga.png',
              },
            ],
          }),
        ],
      }),
      {},
    );

    expect(awsS3Service.upload).not.toHaveBeenCalled();
    expect(awsS3Service.delete).not.toHaveBeenCalled();
    expect(mediaItemProcessor.saveMediaItemInTransaction).toHaveBeenCalledWith(
      manager,
      expect.objectContaining({
        id: 'm1',
        url: 'https://s3/antiga.png',
        isLocalFile: true,
        originalName: 'antiga.png',
        size: 99,
      }),
    );
  });

  it('troca o arquivo de uma mídia já gravada quando um novo é enviado', async () => {
    const existing = buildSection('s1');
    getService.findEntityOrFail.mockResolvedValue(buildPage([existing]));

    const storedMedia = Object.assign(new MediaItemEntity(), {
      id: 'm1',
      url: 'https://s3/antiga.png',
      isLocalFile: true,
    });
    mediaItemProcessor.findMediaItemsByTarget.mockResolvedValue([storedMedia]);
    awsS3Service.upload.mockResolvedValue('https://s3/nova.png');

    const file = {
      fieldname: 'image_0_0.png',
      originalname: 'nova.png',
      size: 42,
    } as Express.Multer.File;

    await service.updateIdeasPage(
      'page-id',
      validDto({
        sections: [
          sectionInput({
            id: 's1',
            medias: [
              {
                id: 'm1',
                title: 'Foto',
                description: '',
                mediaType: MediaType.IMAGE,
                uploadType: UploadType.UPLOAD,
                isLocalFile: true,
                fieldKey: 'image_0_0.png',
              },
            ],
          }),
        ],
      }),
      { 'image_0_0.png': file },
    );

    expect(awsS3Service.delete).toHaveBeenCalledWith('https://s3/antiga.png');
    expect(awsS3Service.upload).toHaveBeenCalledWith(file);
    expect(mediaItemProcessor.saveMediaItemInTransaction).toHaveBeenCalledWith(
      manager,
      expect.objectContaining({
        id: 'm1',
        url: 'https://s3/nova.png',
        originalName: 'nova.png',
        size: 42,
      }),
    );

    // O arquivo antigo só pode sair depois que o registro aponta para o novo.
    const uploadedAt = awsS3Service.upload.mock.invocationCallOrder[0];
    const savedAt =
      mediaItemProcessor.saveMediaItemInTransaction.mock.invocationCallOrder[0];
    const deletedAt = awsS3Service.delete.mock.invocationCallOrder[0];
    expect(uploadedAt).toBeLessThan(savedAt);
    expect(savedAt).toBeLessThan(deletedAt);
  });

  it('descarta do S3 o arquivo enviado quando a atualização falha', async () => {
    const existing = buildSection('s1');
    getService.findEntityOrFail.mockResolvedValue(buildPage([existing]));
    awsS3Service.upload.mockResolvedValue('https://s3/nova.png');
    mediaItemProcessor.saveMediaItemInTransaction.mockRejectedValue(
      new Error('db down'),
    );

    const file = {
      fieldname: 'image_0_0.png',
      originalname: 'nova.png',
      size: 42,
    } as Express.Multer.File;

    await expect(
      service.updateIdeasPage(
        'page-id',
        validDto({
          sections: [
            sectionInput({
              id: 's1',
              medias: [
                {
                  title: 'Foto',
                  description: '',
                  mediaType: MediaType.IMAGE,
                  uploadType: UploadType.UPLOAD,
                  isLocalFile: true,
                  fieldKey: 'image_0_0.png',
                },
              ],
            }),
          ],
        }),
        { 'image_0_0.png': file },
      ),
    ).rejects.toBeInstanceOf(AppInternalException);

    expect(mediaItemProcessor.discardUnreferencedUploads).toHaveBeenCalledWith(
      ['https://s3/nova.png'],
      expect.any(Function),
    );
  });

  it('não apaga o arquivo antigo quando o upload do novo falha', async () => {
    const existing = buildSection('s1');
    getService.findEntityOrFail.mockResolvedValue(buildPage([existing]));

    const storedMedia = Object.assign(new MediaItemEntity(), {
      id: 'm1',
      url: 'https://s3/antiga.png',
      isLocalFile: true,
    });
    mediaItemProcessor.findMediaItemsByTarget.mockResolvedValue([storedMedia]);
    awsS3Service.upload.mockRejectedValue(new Error('s3 fora do ar'));

    const file = {
      fieldname: 'image_0_0.png',
      originalname: 'nova.png',
      size: 42,
    } as Express.Multer.File;

    await expect(
      service.updateIdeasPage(
        'page-id',
        validDto({
          sections: [
            sectionInput({
              id: 's1',
              medias: [
                {
                  id: 'm1',
                  title: 'Foto',
                  description: '',
                  mediaType: MediaType.IMAGE,
                  uploadType: UploadType.UPLOAD,
                  isLocalFile: true,
                  fieldKey: 'image_0_0.png',
                },
              ],
            }),
          ],
        }),
        { 'image_0_0.png': file },
      ),
    ).rejects.toBeInstanceOf(AppInternalException);

    expect(awsS3Service.delete).not.toHaveBeenCalled();
  });

  it('apaga do S3 a mídia retirada da seção', async () => {
    const existing = buildSection('s1');
    getService.findEntityOrFail.mockResolvedValue(buildPage([existing]));

    const storedMedia = Object.assign(new MediaItemEntity(), {
      id: 'm1',
      url: 'https://s3/antiga.png',
      isLocalFile: true,
    });
    mediaItemProcessor.findMediaItemsByTarget.mockResolvedValue([storedMedia]);

    await service.updateIdeasPage(
      'page-id',
      validDto({ sections: [sectionInput({ id: 's1', medias: [] })] }),
      {},
    );

    expect(
      mediaItemProcessor.deleteMediaItemByIdInTransaction,
    ).toHaveBeenCalledWith(manager, storedMedia.id);
    expect(awsS3Service.delete).toHaveBeenCalledWith(storedMedia.url);
  });

  it('verifica referências somente depois de gravar a mídia que reutiliza a URL', async () => {
    const existing = buildSection('s1');
    getService.findEntityOrFail.mockResolvedValue(buildPage([existing]));

    const storedMedia = Object.assign(new MediaItemEntity(), {
      id: 'm1',
      url: 'https://s3/mantida.png',
      isLocalFile: true,
    });
    mediaItemProcessor.findMediaItemsByTarget.mockResolvedValue([storedMedia]);

    await service.updateIdeasPage(
      'page-id',
      validDto({
        sections: [
          sectionInput({
            id: 's1',
            medias: [
              {
                title: 'Reaproveitada',
                description: '',
                mediaType: MediaType.IMAGE,
                uploadType: UploadType.LINK,
                isLocalFile: false,
                url: 'https://s3/mantida.png',
              },
            ],
          }),
        ],
      }),
      {},
    );

    expect(
      mediaItemProcessor.deleteMediaItemByIdInTransaction,
    ).toHaveBeenCalledWith(manager, storedMedia.id);
    expect(mediaItemProcessor.discardUnreferencedUploads).toHaveBeenCalledWith(
      [storedMedia.url],
      expect.any(Function),
    );
    expect(
      mediaItemProcessor.saveMediaItemInTransaction.mock.invocationCallOrder[0],
    ).toBeLessThan(
      mediaItemProcessor.discardUnreferencedUploads.mock.invocationCallOrder[0],
    );
  });

  it('recusa mídia nova marcada como upload sem o arquivo correspondente', async () => {
    await expect(
      service.updateIdeasPage(
        'page-id',
        validDto({
          sections: [
            sectionInput({
              medias: [
                {
                  title: 'Sem arquivo',
                  description: '',
                  mediaType: MediaType.IMAGE,
                  uploadType: UploadType.UPLOAD,
                  isLocalFile: true,
                  fieldKey: 'ausente',
                },
              ],
            }),
          ],
        }),
        {},
      ),
    ).rejects.toBeInstanceOf(AppValidationException);
  });

  it('falha quando a página não tem rota', async () => {
    getRouteService.findRouteByEntityId.mockResolvedValue(null);

    await expect(
      service.updateIdeasPage('page-id', validDto(), {}),
    ).rejects.toBeInstanceOf(AppNotFoundException);
  });

  it('propaga o not found de uma página inexistente', async () => {
    const notFound = new AppNotFoundException(
      ErrorCode.RESOURCE_NOT_FOUND,
      'Página de ideias não encontrada.',
    );
    getService.findEntityOrFail.mockRejectedValue(notFound);

    await expect(service.updateIdeasPage('x', validDto(), {})).rejects.toBe(
      notFound,
    );
  });

  it('embrulha falha inesperada de persistência', async () => {
    ideasPageRepository.updateContent.mockRejectedValue(new Error('db down'));

    await expect(
      service.updateIdeasPage('page-id', validDto(), {}),
    ).rejects.toBeInstanceOf(AppInternalException);
  });

  it('usa o mesmo manager em todas as escritas e só apaga arquivos depois do commit', async () => {
    const old = Object.assign(new MediaItemEntity(), {
      id: 'old',
      isLocalFile: true,
      url: 'https://s3/old',
    });
    getService.findEntityOrFail.mockResolvedValue(
      buildPage([buildSection('s1'), buildSection('removed')]),
    );
    mediaItemProcessor.findMediaItemsByTarget.mockResolvedValue([old]);
    let committed = false;
    ideasPageRepository.runInTransaction.mockImplementationOnce(
      async (work) => {
        const result = await work(manager);
        expect(awsS3Service.delete).not.toHaveBeenCalled();
        committed = true;
        return result;
      },
    );
    awsS3Service.delete.mockImplementation(() => {
      expect(committed).toBe(true);
      return Promise.resolve();
    });
    await service.updateIdeasPage(
      'page-id',
      validDto({ sections: [sectionInput({ id: 's1' }), sectionInput()] }),
      {},
    );
    expect(ideasPageRepository.runInTransaction).toHaveBeenCalledTimes(1);
    expect(ideasPageRepository.saveSection).toHaveBeenCalledWith(
      expect.anything(),
      manager,
    );
    expect(ideasPageRepository.createSection).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      manager,
    );
    expect(
      mediaItemProcessor.processMediaItemsPolymorphic,
    ).toHaveBeenCalledWith(
      [],
      'nova',
      'IdeasSection',
      {},
      expect.any(Function),
      manager,
    );
    expect(ideasPageRepository.removeSectionsByIds).toHaveBeenCalledWith(
      ['removed'],
      manager,
    );
  });

  it('não exclui arquivos antigos se a escrita final falhar após remover uma seção', async () => {
    getService.findEntityOrFail.mockResolvedValue(
      buildPage([buildSection('removed')]),
    );
    mediaItemProcessor.findMediaItemsByTarget.mockResolvedValue([
      Object.assign(new MediaItemEntity(), {
        id: 'm1',
        isLocalFile: true,
        url: 'https://s3/old',
      }),
    ]);
    ideasPageRepository.updateContent.mockRejectedValueOnce(
      new Error('rollback'),
    );
    await expect(
      service.updateIdeasPage('page-id', validDto(), {}),
    ).rejects.toBeInstanceOf(AppInternalException);
    expect(ideasPageRepository.runInTransaction).toHaveBeenCalledTimes(1);
    expect(awsS3Service.delete).not.toHaveBeenCalled();
  });

  it('recusa um arquivo de substituição ausente antes de alterar a seção', async () => {
    getService.findEntityOrFail.mockResolvedValue(
      buildPage([buildSection('s1')]),
    );
    await expect(
      service.updateIdeasPage(
        'page-id',
        validDto({
          sections: [
            sectionInput({
              id: 's1',
              medias: [
                {
                  id: 'm1',
                  mediaType: MediaType.IMAGE,
                  uploadType: UploadType.UPLOAD,
                  isLocalFile: false,
                  fieldKey: 'missing',
                },
              ],
            }),
          ],
        }),
        {},
      ),
    ).rejects.toBeInstanceOf(AppValidationException);
    expect(ideasPageRepository.saveSection).not.toHaveBeenCalled();
  });

  it.each(['foreign', 'duplicate'])(
    'recusa mídia %s sem salvar ou remover arquivos',
    async (mode) => {
      getService.findEntityOrFail.mockResolvedValue(
        buildPage([buildSection('s1')]),
      );
      const media: MediaItemDto = {
        id: 'm1',
        mediaType: MediaType.IMAGE,
        uploadType: UploadType.LINK,
        isLocalFile: false,
        url: 'https://example.org/image.png',
      };
      mediaItemProcessor.findMediaItemsByTarget.mockResolvedValue(
        mode === 'duplicate' ? [media] : [],
      );
      await expect(
        service.updateIdeasPage(
          'page-id',
          validDto({
            sections: [
              sectionInput({
                id: 's1',
                medias: mode === 'duplicate' ? [media, media] : [media],
              }),
            ],
          }),
          {},
        ),
      ).rejects.toBeInstanceOf(AppValidationException);
      expect(
        mediaItemProcessor.saveMediaItemInTransaction,
      ).not.toHaveBeenCalled();
      expect(awsS3Service.delete).not.toHaveBeenCalled();
    },
  );

  it('preserva metadados do arquivo salvo mesmo se o cliente enviar outra URL', async () => {
    getService.findEntityOrFail.mockResolvedValue(
      buildPage([buildSection('s1')]),
    );
    mediaItemProcessor.findMediaItemsByTarget.mockResolvedValue([
      Object.assign(new MediaItemEntity(), {
        id: 'm1',
        isLocalFile: true,
        url: 'https://s3/original',
        size: 123,
        originalName: 'original.png',
      }),
    ]);
    await service.updateIdeasPage(
      'page-id',
      validDto({
        sections: [
          sectionInput({
            id: 's1',
            medias: [
              {
                id: 'm1',
                title: 'Novo título',
                mediaType: MediaType.IMAGE,
                uploadType: UploadType.UPLOAD,
                isLocalFile: true,
                url: 'https://example.org/foreign',
                size: 1,
                originalName: 'wrong.png',
              },
            ],
          }),
        ],
      }),
      {},
    );
    expect(mediaItemProcessor.saveMediaItemInTransaction).toHaveBeenCalledWith(
      manager,
      expect.objectContaining({
        id: 'm1',
        title: 'Novo título',
        url: 'https://s3/original',
        size: 123,
        originalName: 'original.png',
      }),
    );
    expect(awsS3Service.delete).not.toHaveBeenCalled();
  });

  it('troca upload por link limpando os metadados antigos', async () => {
    getService.findEntityOrFail.mockResolvedValue(
      buildPage([buildSection('s1')]),
    );
    mediaItemProcessor.findMediaItemsByTarget.mockResolvedValue([
      Object.assign(new MediaItemEntity(), {
        id: 'm1',
        isLocalFile: true,
        url: 'https://s3/old',
      }),
    ]);
    await service.updateIdeasPage(
      'page-id',
      validDto({
        sections: [
          sectionInput({
            id: 's1',
            medias: [
              {
                id: 'm1',
                mediaType: MediaType.IMAGE,
                uploadType: UploadType.LINK,
                isLocalFile: true,
                url: 'https://example.org/new',
              },
            ],
          }),
        ],
      }),
      {},
    );
    expect(mediaItemProcessor.saveMediaItemInTransaction).toHaveBeenCalledWith(
      manager,
      expect.objectContaining({
        url: 'https://example.org/new',
        isLocalFile: false,
        originalName: '',
        size: 0,
      }),
    );
    expect(awsS3Service.delete).toHaveBeenCalledWith('https://s3/old');
  });
});
