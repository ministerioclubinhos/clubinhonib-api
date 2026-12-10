import { Injectable } from '@nestjs/common';
import { AppNotFoundException, ErrorCode } from 'src/shared/exceptions';
import { ImageSectionCelebrationsRepository } from '../repositories/image-section-celebrations.repository';
import { ImageSectionCelebrationResponseDto } from '../dto/image-section-celebration-response.dto';
import { EMPTY_CELEBRATION } from '../constants';
import { summarizeCelebrations } from '../utils';

/**
 * Alterna a celebração de uma publicação do feed.
 *
 * Só se celebra o que está no ar na galeria pedida: seção inexistente, ainda
 * na fila de revisão (`pageId` nulo) ou de outra galeria responde 404, sem
 * gravar nada. A sessão é exigida pelo `JwtAuthGuard` do controller, que
 * também barra conta desativada.
 */
@Injectable()
export class UpdateImageSectionCelebrationService {
  constructor(
    private readonly repository: ImageSectionCelebrationsRepository,
  ) {}

  async toggle(
    pageId: string,
    sectionId: string,
    userId: string,
  ): Promise<ImageSectionCelebrationResponseDto> {
    const target = await this.repository.findCelebrationTarget(sectionId);
    if (!target || target.pageId !== pageId)
      throw new AppNotFoundException(
        ErrorCode.RESOURCE_NOT_FOUND,
        'Publicação não encontrada no feed',
      );
    if (target.authorId === userId)
      return { ...EMPTY_CELEBRATION, celebrators: [], ownPublication: true };
    const celebrated = await this.repository.toggle(sectionId, userId);
    const summary = summarizeCelebrations(
      await this.repository.findBySections([sectionId]),
      userId,
    ).get(sectionId);
    return {
      celebrated,
      celebrationCount: summary?.count ?? 0,
      celebrators: summary?.names ?? [],
    };
  }
}
