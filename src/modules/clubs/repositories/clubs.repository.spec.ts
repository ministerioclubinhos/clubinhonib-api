import {
  DataSource,
  EntityManager,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';

import { AppConflictException, ErrorCode } from 'src/shared/exceptions';
import { AddressEntity } from 'src/modules/addresses/entities/address.entity/address.entity';
import { CoordinatorProfileEntity } from 'src/modules/coordinator-profiles/entities/coordinator-profile.entity/coordinator-profile.entity';
import { TeacherProfileEntity } from 'src/modules/teacher-profiles/entities/teacher-profile.entity/teacher-profile.entity';

import { ClubEntity } from '../entities/club.entity';
import { Weekday } from '../entities/weekday.enum';
import { ClubsRepository } from './clubs.repository';

describe('ClubsRepository — recorte de alcance por papel', () => {
  let qb: jest.Mocked<SelectQueryBuilder<ClubEntity>>;
  // Mocks soltos: asserir `qb.andWhere` referencia método sem vínculo (unbound-method).
  let andWhere: jest.Mock;
  let clubRepo: jest.Mocked<Repository<ClubEntity>>;
  let repository: ClubsRepository;

  beforeEach(() => {
    andWhere = jest.fn().mockReturnThis();
    qb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere,
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      distinct: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getOne: jest.fn().mockResolvedValue(null),
      getCount: jest.fn().mockResolvedValue(1),
    } as unknown as jest.Mocked<SelectQueryBuilder<ClubEntity>>;

    clubRepo = {
      createQueryBuilder: jest.fn().mockReturnValue(qb),
    } as unknown as jest.Mocked<Repository<ClubEntity>>;

    repository = new ClubsRepository(
      {} as DataSource,
      clubRepo,
      {} as Repository<AddressEntity>,
      {} as Repository<CoordinatorProfileEntity>,
      {} as Repository<TeacherProfileEntity>,
    );
  });

  it('não aplica filtro quando chamado internamente sem contexto (ex.: backfill no boot)', async () => {
    await repository.findAllSimple();
    expect(andWhere).not.toHaveBeenCalled();
  });

  it('não aplica filtro de escopo quando o papel é admin', async () => {
    await repository.findAllSimple({ role: 'admin', userId: 'admin-1' });
    expect(andWhere).not.toHaveBeenCalled();
  });

  it('filtra pelos clubinhos coordenados quando o papel é coordinator', async () => {
    await repository.findAllSimple({ role: 'coordinator', userId: 'coord-u1' });
    expect(andWhere).toHaveBeenCalledWith('coord_user.id = :uid', {
      uid: 'coord-u1',
    });
  });

  it('filtra pelo clubinho do professor quando o papel é teacher', async () => {
    await repository.findAllSimple({ role: 'teacher', userId: 'teach-u1' });
    expect(andWhere).toHaveBeenCalledWith('teacher_user.id = :uid', {
      uid: 'teach-u1',
    });
  });

  it('fecha completamente a leitura (1 = 0) quando o contexto tem papel ausente, desconhecido ou sem userId', async () => {
    await repository.findAllSimple({
      role: undefined,
      userId: 'common-user-1',
    });
    expect(andWhere).toHaveBeenCalledWith('1 = 0');

    qb.andWhere.mockClear();
    await repository.findAllSimple({ role: 'guest', userId: 'guest-1' });
    expect(andWhere).toHaveBeenCalledWith('1 = 0');

    qb.andWhere.mockClear();
    await repository.findAllSimple({ role: 'coordinator', userId: null });
    expect(andWhere).toHaveBeenCalledWith('1 = 0');
  });

  it('userHasAccessToClub nega contexto com papel ausente ou desconhecido', async () => {
    await expect(
      repository.userHasAccessToClub('club-1', {
        role: undefined,
        userId: 'common-user-1',
      }),
    ).resolves.toBe(false);

    await expect(
      repository.userHasAccessToClub('club-1', {
        role: 'unknown',
        userId: 'u-1',
      }),
    ).resolves.toBe(false);

    await expect(
      repository.userHasAccessToClub('club-1', {
        role: 'admin',
        userId: 'admin-1',
      }),
    ).resolves.toBe(true);
  });

  describe('unicidade transacional do número do clubinho (CLUB_NUMBER_IN_USE)', () => {
    it('recusa createClub com 409 CLUB_NUMBER_IN_USE quando já existe clubinho com o mesmo número', async () => {
      const conflictQb = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue({ id: 'existing-club' }),
      } as unknown as SelectQueryBuilder<ClubEntity>;

      const save = jest.fn();
      const txClubRepo = {
        create: jest.fn((data: Partial<ClubEntity>) => data as ClubEntity),
        createQueryBuilder: jest.fn().mockReturnValue(conflictQb),
        save,
      } as unknown as Repository<ClubEntity>;

      const manager = {
        withRepository: jest.fn().mockReturnValue(txClubRepo),
      } as unknown as EntityManager;

      const ds = {
        transaction: jest.fn((cb: (em: EntityManager) => Promise<ClubEntity>) =>
          cb(manager),
        ),
      } as unknown as DataSource;

      const txRepo = new ClubsRepository(
        ds,
        clubRepo,
        {} as Repository<AddressEntity>,
        {} as Repository<CoordinatorProfileEntity>,
        {} as Repository<TeacherProfileEntity>,
      );

      await expect(
        txRepo.createClub({ number: 42, weekday: Weekday.SATURDAY }),
      ).rejects.toMatchObject({
        code: ErrorCode.CLUB_NUMBER_IN_USE,
      });
      await expect(
        txRepo.createClub({ number: 42, weekday: Weekday.SATURDAY }),
      ).rejects.toBeInstanceOf(AppConflictException);
      expect(save).not.toHaveBeenCalled();
    });

    it('recusa updateClub com 409 CLUB_NUMBER_IN_USE ao trocar número para um já ocupado, mas aceita manter o próprio número', async () => {
      const conflictQb = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue({ id: 'other-club' }),
      } as unknown as SelectQueryBuilder<ClubEntity>;

      const responseQb = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue({ id: 'club-1', number: 1 }),
      } as unknown as SelectQueryBuilder<ClubEntity>;

      const txCreateQueryBuilder = jest.fn().mockReturnValue(conflictQb);
      const txClubRepo = {
        findOne: jest.fn().mockImplementation(() =>
          Promise.resolve({
            id: 'club-1',
            number: 1,
            weekday: Weekday.SATURDAY,
            isActive: true,
          }),
        ),
        createQueryBuilder: txCreateQueryBuilder,
        save: jest.fn().mockResolvedValue({ id: 'club-1', number: 1 }),
      } as unknown as Repository<ClubEntity>;

      const manager = {
        withRepository: jest.fn().mockReturnValue(txClubRepo),
        getRepository: jest.fn().mockReturnValue({
          createQueryBuilder: jest.fn().mockReturnValue(responseQb),
        }),
      } as unknown as EntityManager;

      const ds = {
        transaction: jest.fn((cb: (em: EntityManager) => Promise<ClubEntity>) =>
          cb(manager),
        ),
      } as unknown as DataSource;

      const txRepo = new ClubsRepository(
        ds,
        clubRepo,
        {} as Repository<AddressEntity>,
        {} as Repository<CoordinatorProfileEntity>,
        {} as Repository<TeacherProfileEntity>,
      );

      // Trocar de 1 para 99 (ocupado) -> 409
      await expect(
        txRepo.updateClub('club-1', { number: 99 }),
      ).rejects.toMatchObject({
        code: ErrorCode.CLUB_NUMBER_IN_USE,
      });

      // Manter número 1 e mudar apenas horário -> não consulta conflito de número e salva
      txCreateQueryBuilder.mockClear();
      await expect(
        txRepo.updateClub('club-1', { number: 1, time: '10:00' }),
      ).resolves.toMatchObject({ id: 'club-1', number: 1 });
      expect(txCreateQueryBuilder).not.toHaveBeenCalled();
    });
  });
});
