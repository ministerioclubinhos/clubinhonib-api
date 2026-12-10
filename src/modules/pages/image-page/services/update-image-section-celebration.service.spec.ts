import { AppNotFoundException } from 'src/shared/exceptions';
import { ImageSectionCelebrationsRepository } from '../repositories/image-section-celebrations.repository';
import { UpdateImageSectionCelebrationService } from './update-image-section-celebration.service';

describe('UpdateImageSectionCelebrationService', () => {
  const repository = {
    findCelebrationTarget: jest.fn(),
    toggle: jest.fn(),
    findBySections: jest.fn(),
  };
  const service = new UpdateImageSectionCelebrationService(
    repository as unknown as ImageSectionCelebrationsRepository,
  );
  beforeEach(() => jest.resetAllMocks());

  it('seção inexistente responde 404 e não grava nada', async () => {
    repository.findCelebrationTarget.mockResolvedValue(undefined);
    await expect(service.toggle('p1', 's1', 'u1')).rejects.toBeInstanceOf(
      AppNotFoundException,
    );
    expect(repository.toggle).not.toHaveBeenCalled();
  });

  it('seção ainda na fila de revisão responde 404 e não grava nada', async () => {
    repository.findCelebrationTarget.mockResolvedValue({
      authorId: 'autor',
      pageId: null,
    });
    await expect(service.toggle('p1', 's1', 'u1')).rejects.toBeInstanceOf(
      AppNotFoundException,
    );
    expect(repository.toggle).not.toHaveBeenCalled();
  });

  it('seção de outra galeria responde 404 e não grava nada', async () => {
    repository.findCelebrationTarget.mockResolvedValue({
      authorId: 'autor',
      pageId: 'outra',
    });
    await expect(service.toggle('p1', 's1', 'u1')).rejects.toBeInstanceOf(
      AppNotFoundException,
    );
    expect(repository.toggle).not.toHaveBeenCalled();
  });

  it('o autor não celebra a própria publicação', async () => {
    repository.findCelebrationTarget.mockResolvedValue({
      authorId: 'u1',
      pageId: 'p1',
    });
    await expect(service.toggle('p1', 's1', 'u1')).resolves.toMatchObject({
      ownPublication: true,
    });
    expect(repository.toggle).not.toHaveBeenCalled();
  });

  it('alterna e devolve a contagem atualizada', async () => {
    repository.findCelebrationTarget.mockResolvedValue({
      authorId: null,
      pageId: 'p1',
    });
    repository.toggle.mockResolvedValue(true);
    repository.findBySections.mockResolvedValue([
      { sectionId: 's1', userId: 'u2', userName: 'Ana' },
      { sectionId: 's1', userId: 'u1', userName: 'Bia' },
    ]);
    await expect(service.toggle('p1', 's1', 'u1')).resolves.toEqual({
      celebrated: true,
      celebrationCount: 2,
      // u1 (Bia) celebrou: vem primeiro na resposta para ela.
      celebrators: ['Bia', 'Ana'],
    });
    expect(repository.toggle).toHaveBeenCalledWith('s1', 'u1');
  });

  it('desfazer a última celebração zera a contagem', async () => {
    repository.findCelebrationTarget.mockResolvedValue({
      authorId: 'autor',
      pageId: 'p1',
    });
    repository.toggle.mockResolvedValue(false);
    repository.findBySections.mockResolvedValue([]);
    await expect(service.toggle('p1', 's1', 'u1')).resolves.toEqual({
      celebrated: false,
      celebrationCount: 0,
      celebrators: [],
    });
  });
});
