import { Inject, Injectable, Logger } from '@nestjs/common';
import { CreateInboxService } from 'src/modules/notifications/services/create-inbox.service';
import { NotificationType as Notice } from 'src/modules/notifications/types';

import { SiteFeedbacksRepository } from '../repositories/site-feedbacks.repository';
import { GetFeedbacksService } from './get-feedbacks.service';

@Injectable()
export class DeleteFeedbackService {
  @Inject(CreateInboxService) private readonly inbox: CreateInboxService;
  private readonly logger = new Logger(DeleteFeedbackService.name);

  constructor(
    private readonly feedbacksRepository: SiteFeedbacksRepository,
    private readonly getService: GetFeedbacksService,
  ) {}

  async remove(id: string): Promise<{ message: string }> {
    await this.getService.findEntityOrFail(id);
    await this.feedbacksRepository.deleteById(id);

    this.logger.log(`Avaliação do site removida. ID=${id}`);

    await this.inbox?.close(Notice.FEEDBACK_RECEIVED, id);
    return { message: 'Avaliação removida com sucesso' };
  }
}
