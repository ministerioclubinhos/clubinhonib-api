import { Injectable } from '@nestjs/common';
import { DataSource, In, IsNull } from 'typeorm';
import { InboxNotificationEntity } from './inbox.entity';
import {
  NotificationAccess,
  NotificationType as T,
  InboxRow,
  NotificationStatusFilter,
} from './types';
import { visibility } from './inbox-scope';
import { QueryNotificationsDto } from './dto/query-notifications.dto';
import {
  NotificationGroupDto,
  NotificationsPageDto,
  NotificationSummaryDto,
} from './dto/notification-response.dto';
import { inboxItem } from './utils';
import { PhotoCommentNotificationEntity } from '../feed-photo-comments/entities/photo-comment-notification.entity';

@Injectable()
export class InboxRepository {
  constructor(private readonly db: DataSource) {}
  hasEvents(recipientId: string) {
    return this.db
      .getRepository(InboxNotificationEntity)
      .existsBy({ recipientId });
  }

  // Both branches apply ownership before pagination. Neither projects private text.
  private source(access: NotificationAccess) {
    const { sql, args } = visibility(access);
    const legacy = access.feedAvailable
      ? ` UNION ALL SELECT id,'${T.FEED_COMMENT_REJECTED}',createdAt,updatedAt,readAt,commentId,NULL,0 FROM feed_photo_comment_notifications WHERE recipientId=?`
      : '';
    return {
      sql: `(SELECT n.id,n.type,n.createdAt,n.updatedAt,n.readAt,n.targetId,n.stage,n.silent FROM inbox_notifications n JOIN users u ON u.id=n.recipientId WHERE ${sql}${legacy}) inbox`,
      args: access.feedAvailable ? [...args, access.recipientId] : args,
    };
  }

  async summary(access: NotificationAccess): Promise<NotificationSummaryDto> {
    const { sql, args } = this.source(access);
    const [stats, recent] = await Promise.all([
      this.db.query<
        { total: string; unread: string; changed: string | null }[]
      >(
        `SELECT COUNT(*) total,COUNT(*)-COUNT(readAt) unread,CAST(MAX(updatedAt) AS CHAR) changed FROM ${sql}`,
        args,
      ),
      this.db.query<InboxRow[]>(
        `SELECT id,type,createdAt,silent FROM ${sql} WHERE readAt IS NULL ORDER BY createdAt DESC,id DESC LIMIT 10`,
        args,
      ),
    ]);
    const { total, unread, changed } = stats[0];
    return {
      total: Number(total),
      unreadCount: Number(unread),
      revision: ['inbox', total, unread, changed].join(':'),
      recentUnread: recent.map((row) => ({
        id: row.id,
        type: row.type,
        createdAt: row.createdAt.toISOString(),
        ...(Number(row.silent) === 1 ? { silent: true } : {}),
      })),
    };
  }

  async list(
    access: NotificationAccess,
    query: QueryNotificationsDto,
  ): Promise<NotificationsPageDto> {
    const { sql, args } = this.source(access);
    const unread = query.status === NotificationStatusFilter.UNREAD;
    const [counts, rows] = await Promise.all([
      this.db.query<NotificationGroupDto[]>(
        `SELECT type,COUNT(*) total,COUNT(*)-COUNT(readAt) unreadCount FROM ${sql} GROUP BY type ORDER BY unreadCount DESC,type`,
        args,
      ),
      this.db.query<InboxRow[]>(
        `SELECT * FROM ${sql} WHERE 1=1 ${unread ? 'AND readAt IS NULL' : ''} ${query.type ? 'AND type=?' : ''} ORDER BY createdAt DESC,id DESC LIMIT ? OFFSET ?`,
        [
          ...args,
          ...(query.type ? [query.type] : []),
          query.limit,
          (query.page - 1) * query.limit,
        ],
      ),
    ]);
    const groups = counts.map((g) => ({
      type: g.type,
      total: Number(g.total),
      unreadCount: Number(g.unreadCount),
    }));
    const total = groups
      .filter((g) => !query.type || g.type === query.type)
      .reduce((sum, g) => sum + (unread ? g.unreadCount : g.total), 0);
    const page = new NotificationsPageDto(
      rows.map(inboxItem),
      total,
      query.page,
      query.limit,
    );
    page.unreadCount = groups.reduce((sum, g) => sum + g.unreadCount, 0);
    page.groups = groups;
    return page;
  }

  async find(access: NotificationAccess, id: string) {
    const { sql, args } = visibility(access);
    const rows = await this.db.query<InboxNotificationEntity[]>(
      `SELECT n.* FROM inbox_notifications n JOIN users u ON u.id=n.recipientId WHERE n.id=? AND ${sql}`,
      [id, ...args],
    );
    return rows[0] ?? null;
  }
  async read(access: NotificationAccess, id: string) {
    const { sql, args } = visibility(access);
    await this.db.query(
      `UPDATE inbox_notifications n JOIN users u ON u.id=n.recipientId SET n.readAt=CURRENT_TIMESTAMP(6) WHERE n.id=? AND n.readAt IS NULL AND ${sql}`,
      [id, ...args],
    );
    return this.find(access, id);
  }
  async readAll(access: NotificationAccess) {
    const { sql, args } = visibility(access);
    return this.db.transaction(async (m) => {
      const events = await m.query<{ id: string }[]>(
        `SELECT n.id FROM inbox_notifications n JOIN users u ON u.id=n.recipientId WHERE ${sql} AND n.readAt IS NULL FOR UPDATE`,
        args,
      );
      const feed = access.feedAvailable
        ? await m.query<{ id: string }[]>(
            'SELECT id FROM feed_photo_comment_notifications WHERE recipientId=? AND readAt IS NULL FOR UPDATE',
            [access.recipientId],
          )
        : [];
      const readAt = new Date();
      let updated = 0;
      for (const [entity, rows] of [
        [InboxNotificationEntity, events],
        [PhotoCommentNotificationEntity, feed],
      ] as const) {
        for (let i = 0; i < rows.length; i += 500) {
          const result = await m.update(
            entity,
            {
              recipientId: access.recipientId,
              id: In(rows.slice(i, i + 500).map((row) => row.id)),
              readAt: IsNull(),
            },
            { readAt },
          );
          updated += result.affected ?? 0;
        }
      }
      return updated;
    });
  }
}
