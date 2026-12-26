import { Inject, Injectable, Logger } from '@nestjs/common';
import { CreateInboxService } from 'src/modules/notifications/services/create-inbox.service';
import { NotificationType as Notice } from 'src/modules/notifications/types';

import { ContactsRepository } from '../repositories/contacts.repository';
import { GetContactsService } from './get-contacts.service';

@Injectable()
export class DeleteContactService {
  @Inject(CreateInboxService) private readonly inbox: CreateInboxService;
  private readonly logger = new Logger(DeleteContactService.name);

  constructor(
    private readonly contactsRepository: ContactsRepository,
    private readonly getService: GetContactsService,
  ) {}

  async remove(id: string): Promise<{ message: string }> {
    await this.getService.findEntityOrFail(id);
    await this.contactsRepository.deleteById(id);

    this.logger.log(`Contato removido. ID=${id}`);

    await this.inbox?.close(Notice.CONTACT_RECEIVED, id);
    return { message: 'Contato removido com sucesso' };
  }
}
