import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { AcceptedChristEntity } from '../../accepted-christs/entities/accepted-christ.entity';
import { ChildEntity } from '../../children/entities/child.entity';
import { ClubEntity } from '../../clubs/entities/club.entity';
import { PagelaEntity } from '../../pagelas/entities/pagela.entity';
import { TeacherProfileEntity } from '../../teacher-profiles/entities/teacher-profile.entity/teacher-profile.entity';
import { AcceptedChristsStatisticsRepository } from './accepted-christs-statistics.repository';
import { ClubsTeachersStatisticsRepository } from './clubs-teachers-statistics.repository';
import { ExpectedChildrenRepository } from './expected-children.repository';

/** Query builder de mentira: encadeáveis devolvem o próprio objeto. */
function queryBuilderMock(rows: unknown[]) {
  const builder: Record<string, jest.Mock> = {};
  for (const method of [
    'leftJoinAndSelect',
    'innerJoin',
    'leftJoin',
    'addSelect',
    'where',
    'andWhere',
  ]) {
    builder[method] = jest.fn().mockReturnValue(builder);
  }
  builder.getMany = jest.fn().mockResolvedValue(rows);
  return builder;
}

describe('ClubsTeachersStatisticsRepository.findTeachersOfActiveClubs', () => {
  const teachersRepository = { createQueryBuilder: jest.fn() };
  let repository: ClubsTeachersStatisticsRepository;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        ClubsTeachersStatisticsRepository,
        { provide: getRepositoryToken(PagelaEntity), useValue: {} },
        { provide: getRepositoryToken(AcceptedChristEntity), useValue: {} },
        { provide: getRepositoryToken(ChildEntity), useValue: {} },
        { provide: getRepositoryToken(ClubEntity), useValue: {} },
        {
          provide: getRepositoryToken(TeacherProfileEntity),
          useValue: teachersRepository,
        },
        { provide: ExpectedChildrenRepository, useValue: {} },
        { provide: AcceptedChristsStatisticsRepository, useValue: {} },
      ],
    }).compile();
    repository = moduleRef.get(ClubsTeachersStatisticsRepository);
  });

  it('seleciona o clubinho do professor, que é a chave do agrupamento por clubinho', async () => {
    const rows = [{ id: 't1', club: { id: 'c1', number: 7 } }];
    const builder = queryBuilderMock(rows);
    teachersRepository.createQueryBuilder.mockReturnValue(builder);

    const result = await repository.findTeachersOfActiveClubs(['c1']);

    expect(result).toBe(rows);
    // Sem a seleção do clubinho o TypeORM não hidrata `teacher.club` e todo
    // professor some de `/statistics/clubs` (teachers.total = 0).
    expect(builder.innerJoin).toHaveBeenCalledWith('teacher.club', 'club');
    expect(builder.addSelect).toHaveBeenCalledWith(
      expect.arrayContaining(['club.id']),
    );
    expect(builder.leftJoin).not.toHaveBeenCalledWith('teacher.club', 'club');
    expect(builder.andWhere).toHaveBeenCalledWith(
      'club.isActive = :clubActive',
      { clubActive: true },
    );
  });

  it('sem clubinho na página, não consulta o banco', async () => {
    await expect(repository.findTeachersOfActiveClubs([])).resolves.toEqual([]);
    expect(teachersRepository.createQueryBuilder).not.toHaveBeenCalled();
  });
});
