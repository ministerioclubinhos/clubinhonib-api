import { InboxModule } from './inbox.module';
import { InboxRepository } from './inbox.repository';
import { UpdatePushService } from './push/update-push.service';
import { DeletePushService } from './push/delete-push.service';
import { PushRepository } from './push/push.repository';
import { GetPushService } from './push/get-push.service';
import { PushProvider } from './push/push.provider';
import { PushWorker } from './push/push.worker';
import { PushController } from './push/push.controller';
import { Module } from '@nestjs/common';
import { AuthModule } from 'src/core/auth/auth.module';
import { FeatureFlagsCoreModule } from 'src/core/feature-flags/feature-flags-core.module';
import { FeedPhotoCommentsModule } from 'src/modules/feed-photo-comments/feed-photo-comments.module';
import { NotificationsController } from './notifications.controller';
import { GetNotificationsService } from './services/get-notifications.service';
import { UpdateNotificationsService } from './services/update-notifications.service';

/**
 * Fachada da central de notificações (sininho). A caixa de entrada
 * consulta as origens pelos contratos públicos de seus módulos.
 */
@Module({
  imports: [
    InboxModule,
    AuthModule,
    FeatureFlagsCoreModule,
    FeedPhotoCommentsModule,
  ],
  controllers: [PushController, NotificationsController],
  providers: [
    InboxRepository,
    PushRepository,
    GetPushService,
    UpdatePushService,
    DeletePushService,
    PushProvider,
    PushWorker,
    GetNotificationsService,
    UpdateNotificationsService,
  ],
})
export class NotificationsModule {}
