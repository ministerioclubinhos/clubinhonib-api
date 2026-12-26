import { Injectable, Logger } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { requestContextStorage } from 'src/core/request-context/request-context.storage';
import { CreateInboxRepository } from '../create-inbox.repository';
import { InboxEvent, InboxType } from '../types';

@Injectable()
export class CreateInboxService {
  constructor(private readonly repo: CreateInboxRepository) {}
  async publish(event: InboxEvent, manager?: EntityManager): Promise<void> {
    const actorId =
      event.actorId === undefined
        ? requestContextStorage.getStore()?.actorId
        : event.actorId;
    try {
      await this.repo.save({ ...event, actorId }, manager);
    } catch (error: unknown) {
      if (manager) throw error;
      Logger.error(
        'Falha ao registrar aviso ' + event.type,
        CreateInboxService.name,
      );
    }
  }
  async close(
    type: InboxType,
    key: string,
    manager?: EntityManager,
  ): Promise<void> {
    try {
      await this.repo.close(type, key, manager);
    } catch (error: unknown) {
      if (manager) throw error;
      Logger.error('Falha ao encerrar aviso ' + type, CreateInboxService.name);
    }
  }
}
