// Local MySQL integration check. All fixtures and events are rolled back.
const assert = require('node:assert/strict');
const { randomUUID: id } = require('node:crypto');
const db = require('../src/database/data-source').default;
const {
  CreateInboxRepository,
} = require('../src/modules/notifications/create-inbox.repository');
const {
  InboxRepository,
} = require('../src/modules/notifications/inbox.repository');
const { INBOX_COPY } = require('../src/modules/notifications/catalog');

async function exercise(m) {
  const [admin, actor, coord, teacher, other, inactive, club, profile] =
    Array.from({ length: 8 }, () => id());
  const accounts = [admin, actor, coord, teacher, other, inactive];
  const roles = [
    'admin',
    'admin',
    'coordinator',
    'teacher',
    'teacher',
    'admin',
  ];
  for (const [index, user] of accounts.entries()) {
    await m.query(
      'INSERT INTO users (id,email,password,phone,name,active,completed,commonUser,role,noticesUnsubscribedAt) VALUES (?,?,?,?,?, ?,1,0,?,NOW())',
      [
        user,
        user + '@example.invalid',
        'disabled',
        '00000000000',
        'QA',
        user !== inactive,
        roles[index],
      ],
    );
  }
  await m.query(
    'INSERT INTO coordinator_profiles (id,user_id,active) VALUES (?,?,1)',
    [profile, coord],
  );
  await m.query(
    "INSERT INTO clubs (id,number,weekday,isActive,coordinator_profile_id) VALUES (?,?,'saturday',1,?)",
    [club, Math.floor(Math.random() * 900000) + 100000, profile],
  );
  await m.query(
    'INSERT INTO teacher_profiles (id,user_id,club_id,active) VALUES (?,?,?,1)',
    [id(), teacher, club],
  );
  const child = id();
  await m.query(
    "INSERT INTO children (id,name,guardianName,gender,guardianPhone,birthDate,club_id) VALUES (?,'QA','QA','M','00000000000','2018-01-01',?)",
    [child, club],
  );
  const writer = new CreateInboxRepository(db);
  const reader = new InboxRepository({
    query: (sql, args) => m.query(sql, args),
    transaction: (fn) => fn(m),
  });
  const expected = new Map();
  function assign(types, recipients) {
    for (const type of types.split(' ')) expected.set(type, recipients);
  }
  assign(
    'CONTACT_RECEIVED USER_REGISTRATION_PENDING FEED_PHOTO_PENDING FEED_COMMENT_PENDING IDEA_PENDING PLAY_SUBMISSION_PENDING COMMENT_RECEIVED FEEDBACK_RECEIVED LESSON_SUBMITTED_FOR_REVIEW LESSON_STAGE_APPROVED LESSON_CHANGES_REQUESTED LESSON_PUBLISHED',
    [admin],
  );
  assign('LESSON_GENERATION_FAILED', [admin, actor]);
  assign('LESSON_GENERATION_COMPLETED', [actor]);
  assign(
    'ACCOUNT_APPROVED ROLE_CHANGED FEED_PHOTO_APPROVED FEED_PHOTO_REJECTED FEED_COMMENT_APPROVED PLAY_SUBMISSION_APPROVED PLAY_SUBMISSION_REJECTED TEACHER_CLUB_ASSIGNED TEACHER_CLUB_UNASSIGNED',
    [teacher],
  );
  assign(
    'COORDINATOR_CLUB_ASSIGNED COORDINATOR_CLUB_UNASSIGNED COORDINATOR_WEEKLY_SUMMARY',
    [coord],
  );
  assign(
    'WEEK_MATERIAL_PUBLISHED DOCUMENT_PUBLISHED INFORMATIVE_PUBLISHED EVENT_CREATED EVENT_UPDATED EVENT_CANCELLED CLUB_DAY_CANCELLED',
    [admin, coord, teacher, other],
  );
  assign('ACCEPTED_CHRIST_REGISTERED', [admin, coord, teacher]);
  assign('TEACHER_SELF_LINKED_CLUB', [admin, coord]);
  assign('MISSING_PAGELA_REMINDER', [coord, teacher]);
  assert.deepEqual([...expected.keys()].sort(), Object.keys(INBOX_COPY).sort());
  for (const [type, recipients] of expected) {
    const scoped = [
      'ACCEPTED_CHRIST_REGISTERED',
      'MISSING_PAGELA_REMINDER',
      'TEACHER_SELF_LINKED_CLUB',
    ].includes(type);
    const event = {
      key: id(),
      type,
      targetId: type === 'ACCEPTED_CHRIST_REGISTERED' ? child : null,
      actorId: actor,
      clubId: scoped ? club : null,
      userId: type.startsWith('COORDINATOR_')
        ? coord
        : type.startsWith('LESSON_')
          ? actor
          : teacher,
    };
    await writer.save(event, m);
    await writer.save(event, m);
    const rows = await m.query(
      'SELECT recipientId FROM inbox_notifications WHERE eventKey=? AND recipientId IN (?)',
      [event.key, accounts],
    );
    assert.deepEqual(
      rows.map((r) => r.recipientId).sort(),
      [...recipients].sort(),
      type,
    );
  }
  const access = { recipientId: teacher, feedAvailable: true };
  const list = async (a) =>
    (await reader.list(a, { page: 1, limit: 50 })).groups.map((g) => g.type);
  assert((await list(access)).includes('MISSING_PAGELA_REMINDER'));
  assert(
    !(await list({ ...access, feedAvailable: false })).includes(
      'FEED_PHOTO_APPROVED',
    ),
  );
  assert((await list(access)).includes('ACCEPTED_CHRIST_REGISTERED'));
  await m.query('UPDATE children SET club_id=NULL WHERE id=?', [child]);
  assert(!(await list(access)).includes('ACCEPTED_CHRIST_REGISTERED'));
  await m.query('UPDATE teacher_profiles SET club_id=NULL WHERE user_id=?', [
    teacher,
  ]);
  assert(!(await list(access)).includes('MISSING_PAGELA_REMINDER'));
  await m.query("UPDATE users SET role='teacher' WHERE id=?", [admin]);
  assert(
    !(await list({ ...access, recipientId: admin })).includes(
      'CONTACT_RECEIVED',
    ),
  );
  const before = await reader.summary(access);
  assert(before.unreadCount > 0);
  assert.equal(await reader.readAll(access), before.unreadCount);
  assert.equal((await reader.summary(access)).unreadCount, 0);
  console.log(expected.size + ' routing rules passed');
}
async function run() {
  assert(['localhost', '127.0.0.1', '::1'].includes(db.options.host));
  assert.equal(process.env.WEB_PUSH_ENABLED, 'false');
  await db.initialize();
  const runner = db.createQueryRunner();
  try {
    await runner.connect();
    await runner.startTransaction();
    try {
      await exercise(runner.manager);
    } finally {
      await runner.rollbackTransaction();
    }
  } finally {
    await runner.release();
    await db.destroy();
  }
}
run().catch((error) => {
  console.error(error.code || error.message);
  process.exitCode = 1;
});
