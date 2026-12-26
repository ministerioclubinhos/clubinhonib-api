import { Global, Module } from '@nestjs/common';
import { CreateInboxService } from './services/create-inbox.service';
import { CreateInboxRepository } from './create-inbox.repository';
@Global()
@Module({
  providers: [CreateInboxRepository, CreateInboxService],
  exports: [CreateInboxService],
})
export class InboxModule {}
