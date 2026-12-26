import { Inject, Injectable, Logger } from '@nestjs/common';
import { CreateInboxService } from 'src/modules/notifications/services/create-inbox.service';
import { NotificationType as Notice } from 'src/modules/notifications/types';

import { CommentsRepository } from '../repositories/comments.repository';
import { GetCommentsService } from './get-comments.service';

@Injectable()
export class DeleteCommentService {
  @Inject(CreateInboxService) private readonly inbox: CreateInboxService;
  private readonly logger = new Logger(DeleteCommentService.name);

  constructor(
    private readonly commentsRepository: CommentsRepository,
    private readonly getService: GetCommentsService,
  ) {}

  async remove(id: string): Promise<{ message: string }> {
    await this.getService.findEntityOrFail(id);
    await this.commentsRepository.deleteById(id);

    this.logger.log(`Comentário removido. ID=${id}`);

    await this.inbox?.close(Notice.COMMENT_RECEIVED, id);
    return { message: 'Comentário removido com sucesso' };
  }
}
