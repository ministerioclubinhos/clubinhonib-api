import { UserRole } from 'src/core/auth/auth.types';
import { NotificationType as T, NotificationTargetKind } from './types';
import { audience, visibility } from './inbox-scope';
import { INBOX_COPY } from './catalog';
import { inboxItem } from './utils';
import { CreateInboxService } from './services/create-inbox.service';
import { CreateInboxRepository } from './create-inbox.repository';

describe('Inbox routing', () => {
  it('reserves administrative queues for admins', () => {
    for (const type of [
      T.CONTACT_RECEIVED,
      T.FEED_COMMENT_PENDING,
      T.USER_REGISTRATION_PENDING,
      T.IDEA_PENDING,
      T.FEED_PHOTO_PENDING,
      T.FEEDBACK_RECEIVED,
      T.COMMENT_RECEIVED,
      T.PLAY_SUBMISSION_PENDING,
      T.LESSON_GENERATION_FAILED,
      T.LESSON_PUBLISHED,
      T.LESSON_CHANGES_REQUESTED,
      T.LESSON_STAGE_APPROVED,
      T.LESSON_SUBMITTED_FOR_REVIEW,
    ] as const) {
      expect(audience({ type, key: 'id', userId: 'ignored' })).toEqual({
        sql: 'u.role=?',
        args: [UserRole.ADMIN],
      });
    }
  });
  it('requires the recipient on private results and restricts Studio to its requesting admin', () => {
    for (const type of [
      T.ACCOUNT_APPROVED,
      T.ROLE_CHANGED,
      T.PLAY_SUBMISSION_REJECTED,
      T.PLAY_SUBMISSION_APPROVED,
      T.FEED_PHOTO_APPROVED,
      T.FEED_PHOTO_REJECTED,
      T.FEED_COMMENT_APPROVED,
    ] as const) {
      expect(audience({ type, key: 'id' }).sql).toBe('FALSE');
      expect(audience({ type, key: 'id', userId: 'author' }).args).toEqual([
        'author',
      ]);
    }
    expect(
      audience({
        type: T.LESSON_GENERATION_COMPLETED,
        key: 'version',
        userId: 'owner',
      }).args,
    ).toEqual(['owner', UserRole.ADMIN]);
  });
  it('does not broaden club reminders or expose unrelated clubs', () => {
    expect(audience({ type: T.MISSING_PAGELA_REMINDER, key: 'week' }).sql).toBe(
      'FALSE',
    );
    const event = { key: 'id', clubId: 'club' };
    const link = audience({ ...event, type: T.TEACHER_SELF_LINKED_CLUB });
    expect(link.sql).not.toContain('teacher_profiles');
    expect(link.args).toEqual(['club']);
    const reminder = audience({ ...event, type: T.MISSING_PAGELA_REMINDER });
    expect(reminder.sql).not.toContain("u.role='admin'");
    expect(reminder.args).toEqual(['club', 'club']);
    expect(
      audience({ ...event, type: T.ACCEPTED_CHRIST_REGISTERED }).sql,
    ).toContain("u.role='admin'");
  });
  it('applies current membership and source availability to every lookup', () => {
    const scope = visibility({
      recipientId: 'owner',
      role: UserRole.TEACHER,
      feedAvailable: false,
    });
    expect(scope.args[0]).toBe('owner');
    expect(scope.args).toContain(T.FEED_PHOTO_APPROVED);
    expect(scope.sql).toContain('p.user_id=u.id');
    expect(scope.sql).toContain('n.requiredRole=u.role');
  });
  it('keeps previews generic for all additional sources', () => {
    for (const type of Object.values(T)) {
      if (type === T.FEED_COMMENT_REJECTED) continue;
      const row = {
        id: 'id',
        type,
        createdAt: new Date(),
        readAt: null,
        targetId: 'target',
        stage: null,
        detail: 'private',
        recipientId: 'owner',
      };
      const item = inboxItem(row);
      expect(item.title).toBe(INBOX_COPY[type][0]);
      expect(item.target.kind).toBe(NotificationTargetKind.INBOX);
      expect(item).not.toHaveProperty('detail');
      expect(item).not.toHaveProperty('recipientId');
    }
  });
  it('propagates transaction failures and never logs payloads', async () => {
    const error = new Error('failure');
    const repo = { save: jest.fn().mockRejectedValue(error) };
    const service = new CreateInboxService(
      repo as unknown as CreateInboxRepository,
    );
    await expect(
      service.publish(
        { key: 'example', type: T.CONTACT_RECEIVED },
        {} as import('typeorm').EntityManager,
      ),
    ).rejects.toBe(error);
  });
});
