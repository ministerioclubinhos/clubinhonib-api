import {
  HttpException,
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { PushRepository } from './push.repository';
import { PushProvider } from './push.provider';
import { GetPushService } from './get-push.service';
import { PUSH_ATTEMPTS, PUSH_TTL_MS, pushConfig } from './push.config';
import { PushDeliveryEntity } from './push.entity';

@Injectable()
export class PushWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private busy = false;
  private cleanupAt = 0;
  constructor(
    private readonly repository: PushRepository,
    private readonly push: GetPushService,
    private readonly provider: PushProvider,
  ) {}
  onModuleInit() {
    if (pushConfig()) this.timer = setInterval(() => void this.tick(), 5000);
  }
  onModuleDestroy() {
    clearInterval(this.timer);
    this.timer = undefined;
  }
  private async tick() {
    if (this.busy) return;
    this.busy = true;
    try {
      if (Date.now() >= this.cleanupAt) {
        await this.repository.cleanup();
        this.cleanupAt = Date.now() + 3600_000;
      }
      for (let i = 0; i < 20 && this.timer; i++) {
        const job = await this.repository.claim();
        if (!job) break;
        await this.deliver(job);
      }
    } catch {
      Logger.warn('Falha ao processar fila de notificações', 'PushWorker');
    } finally {
      this.busy = false;
    }
  }
  async deliver(job: PushDeliveryEntity) {
    const deadline = job.createdAt.getTime() + PUSH_TTL_MS;
    const finish = (state: string, delay = 0) =>
      this.repository.finish(job, state, delay);
    if (deadline <= Date.now() || job.attempts > PUSH_ATTEMPTS)
      return finish('expired');
    let delay = 15000 * 2 ** (job.attempts - 1);
    try {
      const data = await this.repository.load(job.id);
      if (!data) return;
      const { subscription: s } = data;
      const notice = data.inbox ?? data.notice;
      if (
        !notice ||
        notice.readAt ||
        notice.recipientId !== s.userId ||
        s.expiresAt.getTime() <= Date.now() ||
        s.applicationKey !==
          (await this.push.key(s.userId, data.inbox?.id, !data.inbox))
      )
        return finish('cancelled');
      const ttl = Math.floor((deadline - Date.now()) / 1000);
      if (ttl <= 0) return finish('expired');
      const { status, retryAfter } = await this.provider.send(
        s,
        notice.id,
        ttl,
      );
      if (status >= 200 && status < 300) return finish('accepted');
      if (status === 410 || status === 404)
        return this.repository.remove(s.userId, s.id);
      if (status < 500 && status !== 429 && status !== 408)
        return finish('failed');
      if (retryAfter) delay = Math.max(delay, retryAfter);
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() < 500)
        return finish('cancelled');
    }
    return job.attempts >= PUSH_ATTEMPTS || Date.now() + delay >= deadline
      ? finish('failed')
      : finish('pending', delay);
  }
}
