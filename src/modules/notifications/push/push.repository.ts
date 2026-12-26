import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DataSource, EntityManager, LessThanOrEqual, MoreThan } from 'typeorm';
import { PushDeliveryEntity, PushSubscriptionEntity } from './push.entity';
import { PUSH_LEASE_MS, pushConfig } from './push.config';
import { PushSubscriptionDto } from './push.dto';

export async function queuePush(
  manager: EntityManager,
  userId: string,
  noticeId: string,
  inbox = false,
) {
  if (!pushConfig()) return;
  const subscriptions = await manager.find(PushSubscriptionEntity, {
    where: { userId, expiresAt: MoreThan(new Date()) },
    select: { id: true },
    lock: { mode: 'pessimistic_read' },
  });
  if (subscriptions.length)
    await manager.insert(
      PushDeliveryEntity,
      subscriptions.map(({ id }) => ({
        ...(inbox ? { inboxId: noticeId } : { noticeId }),
        subscriptionId: id,
        nextAttempt: new Date(),
      })),
    );
}
@Injectable()
export class PushRepository {
  constructor(private readonly db: DataSource) {}
  async register(userId: string, input: PushSubscriptionDto) {
    const { endpoint, auth, p256dh, applicationKey } = input;
    const endpointHash = createHash('sha256').update(endpoint).digest('hex');
    const expiresAt = new Date(
      Math.min(input.expirationTime ?? Infinity, Date.now() + PUSH_LEASE_MS),
    );
    return this.db.transaction(async (manager) => {
      const existing = await manager.findOne(PushSubscriptionEntity, {
        where: { endpointHash },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        existing &&
        (existing.userId !== userId ||
          existing.auth !== auth ||
          existing.p256dh !== p256dh ||
          existing.applicationKey !== applicationKey)
      )
        return null;
      const saved = await manager.save(PushSubscriptionEntity, {
        id: existing?.id,
        userId,
        endpointHash,
        endpoint,
        auth,
        p256dh,
        applicationKey,
        expiresAt,
      });
      return { id: saved.id, expiresAt };
    });
  }
  async remove(userId: string, id: string) {
    await this.db.manager.delete(PushSubscriptionEntity, { userId, id });
  }
  async claim() {
    return this.db.transaction(async (manager) => {
      const job = await manager.findOne(PushDeliveryEntity, {
        where: { state: 'pending', nextAttempt: LessThanOrEqual(new Date()) },
        order: { nextAttempt: 'ASC' },
        lock: { mode: 'pessimistic_write', onLocked: 'skip_locked' },
      });
      if (!job) return null;
      job.attempts++;
      job.nextAttempt = new Date(Date.now() + 60_000);
      return manager.save(job);
    });
  }
  load(id: string) {
    return this.db.getRepository(PushDeliveryEntity).findOne({
      where: { id },
      relations: { subscription: true, notice: true, inbox: true },
    });
  }
  async finish(job: PushDeliveryEntity, state: string, delay = 0) {
    await this.db.manager.update(
      PushDeliveryEntity,
      { id: job.id, attempts: job.attempts },
      { state, nextAttempt: new Date(Date.now() + delay) },
    );
  }
  async cleanup() {
    await this.db.manager.delete(PushSubscriptionEntity, {
      expiresAt: LessThanOrEqual(new Date()),
    });
    await this.db.manager.delete(PushDeliveryEntity, {
      createdAt: LessThanOrEqual(new Date(Date.now() - 7 * 86400_000)),
    });
  }
}
