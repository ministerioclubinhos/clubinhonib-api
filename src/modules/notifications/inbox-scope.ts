import { UserRole } from 'src/core/auth/auth.types';
import { ADMIN_TYPES, BROADCAST_TYPES, FEED_TYPES } from './catalog';
import { InboxEvent, NotificationAccess, NotificationType as T } from './types';

// References the authenticated user's row, never a client-provided club.
function member(club: string, coordinatorOnly = false): string {
  const coordinator = `(u.role='coordinator' AND EXISTS (SELECT 1 FROM clubs c JOIN coordinator_profiles p ON p.id=c.coordinator_profile_id WHERE c.id=${club} AND c.isActive=1 AND p.active=1 AND p.user_id=u.id))`;
  if (coordinatorOnly) return coordinator;
  return `(${coordinator} OR (u.role='teacher' AND EXISTS (SELECT 1 FROM teacher_profiles p JOIN clubs c ON c.id=p.club_id WHERE c.id=${club} AND c.isActive=1 AND p.active=1 AND p.user_id=u.id)))`;
}

export function audience(e: InboxEvent): { sql: string; args: string[] } {
  const admin = { sql: 'u.role=?', args: [UserRole.ADMIN] };
  if (
    e.type === T.ACCEPTED_CHRIST_REGISTERED ||
    e.type === T.TEACHER_SELF_LINKED_CLUB ||
    e.type === T.MISSING_PAGELA_REMINDER
  ) {
    const link = e.type === T.TEACHER_SELF_LINKED_CLUB;
    const includeAdmins = e.type !== T.MISSING_PAGELA_REMINDER;
    if (!e.clubId) return includeAdmins ? admin : { sql: 'FALSE', args: [] };
    return {
      sql: (includeAdmins ? "u.role='admin' OR " : '') + member('?', link),
      args: link ? [e.clubId] : [e.clubId, e.clubId],
    };
  }
  if (ADMIN_TYPES.has(e.type)) return admin;
  if (BROADCAST_TYPES.has(e.type)) return { sql: 'TRUE', args: [] };
  if (!e.userId) return { sql: 'FALSE', args: [] };
  const role =
    e.type === T.LESSON_GENERATION_COMPLETED
      ? UserRole.ADMIN
      : [
            T.COORDINATOR_WEEKLY_SUMMARY,
            T.COORDINATOR_CLUB_ASSIGNED,
            T.COORDINATOR_CLUB_UNASSIGNED,
          ].includes(e.type)
        ? UserRole.COORDINATOR
        : [T.TEACHER_CLUB_ASSIGNED, T.TEACHER_CLUB_UNASSIGNED].includes(e.type)
          ? UserRole.TEACHER
          : null;
  return role
    ? { sql: 'u.id=? AND u.role=?', args: [e.userId, role] }
    : { sql: 'u.id=?', args: [e.userId] };
}

export function visibility(access: NotificationAccess) {
  const feed = access.feedAvailable
    ? ''
    : ` AND n.type NOT IN (${FEED_TYPES.map(() => '?').join(',')})`;
  return {
    sql: `n.recipientId=? AND u.active=1 AND (n.requiredRole IS NULL OR n.requiredRole=u.role) AND (n.clubId IS NULL OR ${member('n.clubId')})
      AND (n.type<>'${T.ACCEPTED_CHRIST_REGISTERED}' OR EXISTS (
        SELECT 1 FROM children ch WHERE ch.id=n.targetId AND (u.role='admin' OR ch.club_id=n.clubId)
      ))${feed}`,
    args: [access.recipientId, ...(access.feedAvailable ? [] : FEED_TYPES)],
  };
}
