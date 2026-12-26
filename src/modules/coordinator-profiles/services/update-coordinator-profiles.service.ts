import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { CreateInboxService } from 'src/modules/notifications/services/create-inbox.service';
import { NotificationType as Notice } from 'src/modules/notifications/types';

import { AccessContext } from 'src/core/auth/auth.types';

import { CoordinatorProfilesRepository } from '../repositories/coordinator-profiles.repository';
import { assertCanManageCoordinatorProfiles } from '../utils';

/** Vínculo entre clubinho e coordenador. */
@Injectable()
export class UpdateCoordinatorProfilesService {
  @Inject(CreateInboxService) private readonly inbox: CreateInboxService;
  constructor(private readonly repo: CoordinatorProfilesRepository) {}

  async assignClub(
    context: AccessContext,
    coordinatorId: string,
    clubId: string,
  ): Promise<void> {
    assertCanManageCoordinatorProfiles(context);

    const change = await this.repo.assignClubToCoordinator(
      coordinatorId,
      clubId,
    );
    await this.notify(change, context);
  }

  async unassignClub(
    context: AccessContext,
    coordinatorId: string,
    clubId: string,
  ): Promise<void> {
    assertCanManageCoordinatorProfiles(context);

    const change = await this.repo.unassignClubFromCoordinator(
      coordinatorId,
      clubId,
    );
    await this.notify(change, context);
  }

  async moveClub(
    context: AccessContext,
    fromCoordinatorId: string,
    clubId: string,
    toCoordinatorId: string,
  ): Promise<void> {
    assertCanManageCoordinatorProfiles(context);

    const change = await this.repo.moveClubBetweenCoordinators(
      fromCoordinatorId,
      clubId,
      toCoordinatorId,
    );
    await this.notify(change, context);
  }
  private async notify(
    change: Awaited<
      ReturnType<CoordinatorProfilesRepository['moveClubBetweenCoordinators']>
    >,
    context: AccessContext,
  ) {
    if (!change) return;
    const event = {
      key: randomUUID(),
      actorId: context.userId,
      detail: 'Clubinho ' + change.number,
    };
    if (change.previous)
      await this.inbox?.publish({
        ...event,
        type: Notice.COORDINATOR_CLUB_UNASSIGNED,
        userId: change.previous,
      });
    if (change.next)
      await this.inbox?.publish({
        ...event,
        type: Notice.COORDINATOR_CLUB_ASSIGNED,
        userId: change.next,
      });
  }

  /**
   * Acompanha a situação da conta, preservando os clubinhos.
   *
   * Chamado pelo módulo de usuários quando `active` muda. O perfil continua
   * existindo e coordenando as mesmas turmas: quem sai de vez é removido pela
   * troca de papel ou pela exclusão da conta.
   */
  async setActiveForUser(userId: string, active: boolean): Promise<void> {
    await this.repo.setActiveByUserId(userId, active);
  }
}
