import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { UserRole } from 'src/core/auth/auth.types';
import { GROUPED_TYPES } from './catalog';
import { InboxNotificationEntity } from './inbox.entity';
import { audience } from './inbox-scope';
import {
  InboxEvent,
  InboxRecipient,
  InboxType,
  NotificationType as T,
} from './types';
import { pushConfig } from './push/push.config';
import { queuePush } from './push/push.repository';
@Injectable()
export class CreateInboxRepository {
  constructor(private readonly db: DataSource) {}
  close(type: InboxType, eventKey: string, manager?: EntityManager) {
    return (manager ?? this.db.manager).delete(InboxNotificationEntity, {
      type,
      eventKey,
    });
  }
  save(e: InboxEvent, manager?: EntityManager) {
    return manager
      ? this.write(manager, e)
      : this.db.transaction((m) => this.write(m, e));
  }
  private async write(m: EntityManager, e: InboxEvent) {
    const { sql, args } = audience(e);
    const includeActor =
      e.type === T.LESSON_GENERATION_COMPLETED ||
      e.type === T.LESSON_GENERATION_FAILED;
    const grouped = GROUPED_TYPES.has(e.type);
    const users = await m.query<InboxRecipient[]>(
      `SELECT u.id,u.role FROM users u WHERE u.active=1 AND u.id<>? AND (${sql}) ORDER BY u.id`,
      [includeActor ? '' : (e.actorId ?? ''), ...args],
    );
    for (let start = 0; start < users.length; start += 250) {
      const batch = users.slice(start, start + 250);
      const ids = batch.map((u) => u.id);
      const placeholders = ids.map(() => '?').join(',');
      // Serialize only recipients of the same administrative queues, in stable order.
      if (grouped)
        await m.query(
          `SELECT id FROM users WHERE id IN (${placeholders}) ORDER BY id FOR UPDATE`,
          ids,
        );
      const waiting = grouped
        ? await m.query<{ recipientId: string }[]>(
            `SELECT recipientId FROM inbox_notifications WHERE type=? AND requiredRole='admin' AND readAt IS NULL AND recipientId IN (${placeholders}) FOR UPDATE`,
            [e.type, ...ids],
          )
        : [];
      const quiet = new Set(waiting.map((row) => row.recipientId));
      const records = batch.map((u) => ({
        id: randomUUID(),
        recipientId: u.id,
        eventKey: e.key,
        type: e.type,
        requiredRole:
          grouped ||
          e.type === T.ACCEPTED_CHRIST_REGISTERED ||
          e.clubId ||
          e.type.startsWith('LESSON_') ||
          e.type.startsWith('COORDINATOR_') ||
          e.type.startsWith('TEACHER_')
            ? u.role
            : null,
        clubId: u.role === UserRole.ADMIN ? null : (e.clubId ?? null),
        targetId: e.targetId ?? null,
        stage: e.stage ?? null,
        detail: e.detail ?? null,
        silent: u.role === UserRole.ADMIN && quiet.has(u.id),
      }));
      await m
        .createQueryBuilder()
        .insert()
        .into(InboxNotificationEntity)
        .values(records)
        .orUpdate(['eventKey'], ['recipientId', 'type', 'eventKey'])
        .updateEntity(false)
        .execute();
      if (!pushConfig()) continue;
      // Only rows newly inserted by this attempt can enqueue delivery.
      const fresh = await m.query<{ id: string; recipientId: string }[]>(
        `SELECT id,recipientId FROM inbox_notifications WHERE silent=0 AND id IN (${placeholders})`,
        records.map((n) => n.id),
      );
      for (const row of fresh)
        await queuePush(m, row.recipientId, row.id, true);
    }
  }
}
