import { EntityManager, FindManyOptions, Repository } from 'typeorm';
import { MediaItemEntity } from './media-item/media-item.entity';
import {
  MEDIA_UPLOAD_ORDER,
  MediaItemRepository,
} from './media-item-repository';

describe('MediaItemRepository: ordem das mídias', () => {
  const find = jest
    .fn<Promise<MediaItemEntity[]>, [FindManyOptions<MediaItemEntity>]>()
    .mockResolvedValue([]);
  const repo = new MediaItemRepository({
    find,
  } as unknown as Repository<MediaItemEntity>);

  beforeEach(() => find.mockClear());

  it('lê na ordem de envio (createdAt, depois id) em todas as buscas por alvo', async () => {
    await repo.findByTarget('t1', 'ImagesPage');
    await repo.findByTargetAnyType('t1', ['ImagesPage']);
    await repo.findManyByTargetsAnyType(['t1', 't2'], ['ImagesPage']);
    await repo.findManyByTargets(['t1', 't2'], 'ImagesPage');

    expect(find).toHaveBeenCalledTimes(4);
    for (const [options] of find.mock.calls) {
      expect(options.order).toEqual({ createdAt: 'ASC', id: 'ASC' });
    }
    expect(MEDIA_UPLOAD_ORDER).toEqual({ createdAt: 'ASC', id: 'ASC' });
  });

  it('também ordena a leitura dentro da transação', async () => {
    const managerFind = jest.fn().mockResolvedValue([]);
    await repo.findByTargetInTransaction(
      { find: managerFind } as unknown as EntityManager,
      't1',
      'ImagesPage',
    );
    expect(managerFind).toHaveBeenCalledWith(MediaItemEntity, {
      where: { targetId: 't1', targetType: 'ImagesPage' },
      order: MEDIA_UPLOAD_ORDER,
    });
  });
});
