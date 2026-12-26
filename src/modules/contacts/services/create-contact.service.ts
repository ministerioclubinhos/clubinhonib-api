import { Inject, Injectable, Logger } from '@nestjs/common';
import { CreateInboxService } from 'src/modules/notifications/services/create-inbox.service';
import { NotificationType as Notice } from 'src/modules/notifications/types';

import { NotificationService } from 'src/shared/providers/notification/notification.service';

import { ContactsRepository } from '../repositories/contacts.repository';
import { CreateContactDto } from '../dto/create-contact.dto';
import { ContactResponseDto } from '../dto/contact-response.dto';
import { toContactResponse } from '../mappers';

@Injectable()
export class CreateContactService {
  @Inject(CreateInboxService) private readonly inbox: CreateInboxService;
  private readonly logger = new Logger(CreateContactService.name);

  constructor(
    private readonly contactsRepository: ContactsRepository,
    private readonly notificationService: NotificationService,
  ) {}

  async create(dto: CreateContactDto): Promise<ContactResponseDto> {
    // A rota é pública e a mensagem é pessoal: nada do conteúdo entra no log.
    const contact = await this.contactsRepository.createOne(dto);
    this.logger.log(`Contato criado. ID=${contact.id}`);

    // O aviso à equipe nunca derruba o envio: a mensagem já está salva.
    await this.inbox?.publish({
      type: Notice.CONTACT_RECEIVED,
      key: contact.id,
    });
    await this.notificationService.notifyNewContact(contact);

    return toContactResponse(contact);
  }
}
