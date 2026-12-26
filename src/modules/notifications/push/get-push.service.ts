import { InboxRepository } from '../inbox.repository';
import { Injectable } from '@nestjs/common';
import { FeatureFlagKeys } from 'src/core/feature-flags/enums/feature-flag-keys.enum';
import { GetFeatureFlagsService } from 'src/core/feature-flags/services/get-feature-flags.service';
import { GetNotificationsService } from '../services/get-notifications.service';
import { pushConfig } from './push.config';
@Injectable()
export class GetPushService {
  constructor(
    private readonly notifications: GetNotificationsService,
    private readonly flags: GetFeatureFlagsService,
    private readonly inbox: InboxRepository,
  ) {}
  async key(userId: string, inboxId?: string, legacy = false) {
    const config = pushConfig();
    if (!config) return null;
    const access = await this.notifications.resolveAccess(userId);
    if (inboxId && !(await this.inbox.find(access, inboxId))) return null;
    return (!legacy || access.feedAvailable) &&
      (await this.flags.isEnabled(
        FeatureFlagKeys.BROWSER_NOTIFICATIONS,
        access.role,
      ))
      ? config.publicKey
      : null;
  }
}
