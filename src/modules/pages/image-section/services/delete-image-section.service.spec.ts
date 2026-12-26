import { CreateInboxService } from 'src/modules/notifications/services/create-inbox.service';
import { Test } from '@nestjs/testing';
import { EntityManager } from 'typeorm';

import { AppNotFoundException } from 'src/shared/exceptions';
import { AwsS3Service } from 'src/shared/providers/aws/aws-s3.service';
import { MediaItemProcessor } from 'src/shared/media/media-item-processor';
import { MediaItemEntity } from 'src/shared/media/media-item/media-item.entity';
import { MediaTargetType } from 'src/shared/media/media-target-type.enum';
import { ImageSectionEntity } from 'src/modules/pages/image-page/entity/Image-section.entity';

import { ImageSectionRepository } from '../repository/image-section.repository';
import { ImageSectionDeleteService } from './delete-image-section.service';

const section = Object.assign(new ImageSectionEntity(), {
  id: 'section-id',
  caption: 'Encontro',
  description: '',
  public: false,
  page: null,
});

const media = Object.assign(new MediaItemEntity(), {
  id: 'media-id',
  url: 'https://bucket/foto.jpg',
  isLocalFile: true,
  targetId: 'section-id',
  targetType: MediaTargetType.ImagesPage,
});

const inbox = { publish: jest.fn(), close: jest.fn() };

describe('ImageSectionDeleteService', () => {
  const manager = {} as EntityManager;
  // A transação é aberta pelo repositório: o caso de uso entrega o bloco de
  // escritas e não conhece mais `DataSource`.
  const sectionRepository = {
    runInTransaction: jest.fn((run: (m: EntityManager) => Promise<unknown>) =>
      run(manager),
    ),
    findById: jest.fn(),
    removeInTransaction: jest.fn(),
  };
  const mediaItemProcessor = {
    removeTargetUploadsInTransaction: jest.fn(),
    discardUnreferencedUploads: jest.fn(),
  };
  const awsS3Service = { delete: jest.fn() };

  let service: ImageSectionDeleteService;

  beforeEach(async () => {
    jest.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      providers: [
        { provide: CreateInboxService, useValue: inbox },
        ImageSectionDeleteService,
        { provide: ImageSectionRepository, useValue: sectionRepository },
        { provide: MediaItemProcessor, useValue: mediaItemProcessor },
        { provide: AwsS3Service, useValue: awsS3Service },
      ],
    }).compile();

    service = moduleRef.get(ImageSectionDeleteService);
  });

  it('remove mídias e seção na mesma transação e só então descarta do S3', async () => {
    const order: string[] = [];
    sectionRepository.findById.mockResolvedValue(section);
    mediaItemProcessor.removeTargetUploadsInTransaction.mockImplementation(
      () => {
        order.push('mídias');
        return Promise.resolve([media.url]);
      },
    );
    sectionRepository.removeInTransaction.mockImplementation(() => {
      order.push('seção');
      return Promise.resolve();
    });
    mediaItemProcessor.discardUnreferencedUploads.mockImplementation(() => {
      order.push('s3');
      return Promise.resolve(1);
    });

    await service.deleteSection('section-id');

    expect(sectionRepository.runInTransaction).toHaveBeenCalledTimes(1);
    expect(
      mediaItemProcessor.removeTargetUploadsInTransaction,
    ).toHaveBeenCalledWith(manager, 'section-id', MediaTargetType.ImagesPage);
    expect(sectionRepository.removeInTransaction).toHaveBeenCalledWith(
      manager,
      section,
    );
    expect(mediaItemProcessor.discardUnreferencedUploads).toHaveBeenCalledWith(
      [media.url],
      expect.any(Function),
    );
    expect(order).toEqual(['mídias', 'seção', 's3']);
  });

  it('não remove nada quando a seção não existe', async () => {
    sectionRepository.findById.mockResolvedValue(null);

    await expect(service.deleteSection('sumida')).rejects.toBeInstanceOf(
      AppNotFoundException,
    );

    expect(sectionRepository.runInTransaction).not.toHaveBeenCalled();
    expect(
      mediaItemProcessor.discardUnreferencedUploads,
    ).not.toHaveBeenCalled();
  });

  it('não apaga arquivo do S3 quando a transação falha', async () => {
    sectionRepository.findById.mockResolvedValue(section);
    mediaItemProcessor.removeTargetUploadsInTransaction.mockResolvedValue([
      media.url,
    ]);
    sectionRepository.removeInTransaction.mockRejectedValue(
      new Error('banco fora'),
    );

    await expect(service.deleteSection('section-id')).rejects.toThrow();

    expect(
      mediaItemProcessor.discardUnreferencedUploads,
    ).not.toHaveBeenCalled();
  });
});
