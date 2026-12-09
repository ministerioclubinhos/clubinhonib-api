import { DataSource, EntityManager, Repository } from 'typeorm';

import { UserRole } from 'src/core/auth/auth.types';
import { UserEntity } from 'src/core/user/entities/user.entity';
import { ClubEntity } from 'src/modules/clubs/entities/club.entity';
import {
  AppBusinessException,
  AppForbiddenException,
  AppNotFoundException,
  ErrorCode,
} from 'src/shared/exceptions';

import { TeacherProfileEntity } from '../entities/teacher-profile.entity/teacher-profile.entity';
import { TeacherProfilesRepository } from './teacher-profiles.repository';

describe('TeacherProfilesRepository — linkTeacherToClubByNumber', () => {
  let repo: TeacherProfilesRepository;
  let txTeacher: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let txClub: {
    findOne: jest.Mock;
  };
  let txUser: {
    findOne: jest.Mock;
  };

  const teacherRepoToken = {} as Repository<TeacherProfileEntity>;
  const clubRepoToken = {} as Repository<ClubEntity>;
  const userRepoToken = {} as Repository<UserEntity>;

  beforeEach(() => {
    txTeacher = {
      findOne: jest.fn(),
      create: jest.fn((input: Partial<TeacherProfileEntity>) => ({
        id: 'tp-new',
        ...input,
      })),
      save: jest.fn((entity: TeacherProfileEntity) =>
        Promise.resolve({ ...entity, id: entity.id ?? 'tp-saved' }),
      ),
    };
    txClub = { findOne: jest.fn() };
    txUser = { findOne: jest.fn() };

    const manager = {
      withRepository: jest.fn((token: unknown) => {
        if (token === teacherRepoToken) return txTeacher;
        if (token === clubRepoToken) return txClub;
        if (token === userRepoToken) return txUser;
        throw new Error('Unexpected repository token');
      }),
    } as unknown as EntityManager;

    const dataSource = {
      transaction: jest.fn((cb: (em: EntityManager) => Promise<unknown>) =>
        cb(manager),
      ),
    } as unknown as DataSource;

    repo = new TeacherProfilesRepository(
      dataSource,
      teacherRepoToken,
      clubRepoToken,
      userRepoToken,
    );
  });

  it('recusa com 404 USER_NOT_FOUND quando o usuário não existe', async () => {
    txUser.findOne.mockResolvedValue(null);

    await expect(
      repo.linkTeacherToClubByNumber('user-missing', 100),
    ).rejects.toMatchObject({
      code: ErrorCode.USER_NOT_FOUND,
    });
    await expect(
      repo.linkTeacherToClubByNumber('user-missing', 100),
    ).rejects.toBeInstanceOf(AppNotFoundException);
    expect(txTeacher.save).not.toHaveBeenCalled();
  });

  it('recusa com 403 ACCESS_DENIED quando quem chama é coordenador ou administrador (sem criar TeacherProfile espúrio)', async () => {
    for (const role of [UserRole.COORDINATOR, UserRole.ADMIN]) {
      txUser.findOne.mockResolvedValue({ id: `u-${role}`, role });

      await expect(
        repo.linkTeacherToClubByNumber(`u-${role}`, 100),
      ).rejects.toBeInstanceOf(AppForbiddenException);
      await expect(
        repo.linkTeacherToClubByNumber(`u-${role}`, 100),
      ).rejects.toMatchObject({
        code: ErrorCode.ACCESS_DENIED,
      });
      expect(txTeacher.create).not.toHaveBeenCalled();
      expect(txTeacher.save).not.toHaveBeenCalled();
    }
  });

  it('recusa com CLUB_NOT_FOUND quando o número de clubinho não existe ou está inativo', async () => {
    txUser.findOne.mockResolvedValue({ id: 'u-prof', role: UserRole.TEACHER });
    txClub.findOne.mockResolvedValue(null);

    await expect(
      repo.linkTeacherToClubByNumber('u-prof', 9999),
    ).rejects.toBeInstanceOf(AppBusinessException);
    await expect(
      repo.linkTeacherToClubByNumber('u-prof', 9999),
    ).rejects.toMatchObject({
      code: ErrorCode.CLUB_NOT_FOUND,
    });
  });

  it('recusa com PROFILE_INVALID_OPERATION quando o professor já possui clubinho vinculado', async () => {
    txUser.findOne.mockResolvedValue({ id: 'u-prof', role: UserRole.TEACHER });
    txClub.findOne.mockResolvedValue({
      id: 'club-2',
      number: 200,
      isActive: true,
    });
    txTeacher.findOne.mockResolvedValue({
      id: 'tp-1',
      club: { id: 'club-1', number: 100 },
    });

    await expect(
      repo.linkTeacherToClubByNumber('u-prof', 200),
    ).rejects.toMatchObject({
      code: ErrorCode.PROFILE_INVALID_OPERATION,
    });
    expect(txTeacher.save).not.toHaveBeenCalled();
  });

  it('vincula professor sem clubinho ao clubinho ativo informado', async () => {
    const user = { id: 'u-prof', role: UserRole.TEACHER };
    const club = { id: 'club-1', number: 100, isActive: true };
    txUser.findOne.mockResolvedValue(user);
    txClub.findOne.mockResolvedValue(club);
    txTeacher.findOne.mockResolvedValue({
      id: 'tp-1',
      user,
      active: true,
      club: null,
    });

    const saved = await repo.linkTeacherToClubByNumber('u-prof', 100);
    expect(saved.club).toEqual(club);
    expect(txTeacher.save).toHaveBeenCalledTimes(1);
  });
});
