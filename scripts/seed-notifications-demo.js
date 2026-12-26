/**
 * Semeia avisos de demonstração para a central de notificações (`/notificacoes`).
 *
 * Para cada usuário ativo dos três perfis (admin, coordinator, teacher) cria
 * comentários reprovados no feed e o aviso correspondente, com mistura de
 * lidos/não lidos e datas espalhadas (agora, horas, dias e semanas atrás) —
 * o suficiente para ver paginação, filtros e o visual dos cartões.
 *
 * Dados marcados com `requestId` iniciando por `seed-notif-`: rodar de novo
 * apaga os anteriores e recria. Recusa banco que não seja local, a menos que
 * `ALLOW_REMOTE_SEED=1`.
 *
 * Também cria contas de cenário (senha `Senha123@`) para cada perfil, cobrindo
 * todas as origens mapeadas do sininho (doc/plan-implementation/
 * sistema-notificacoes-sininho-refatoracao.md §2.2):
 *   notif.<perfil>.pendencias@teste.clubinhonib.com — só pendências de perfil
 *     (sem foto, nome curto, sem dados pessoais/preferências; professor sem
 *     clubinho → convite de vínculo), nenhum aviso.
 *   notif.<perfil>.avisos@teste.clubinhonib.com — 25 avisos (3 páginas), mistos.
 *   notif.<perfil>.lidos@teste.clubinhonib.com — 12 avisos, todos lidos.
 *   notif.<perfil>.vazio@teste.clubinhonib.com — nenhum aviso.
 * A verificação de e-mail depende do envio real do e-mail e não é semeada.
 *
 * Uso:
 *   npm run seed:notifications
 *   PER_USER=25 npm run seed:notifications
 *   SEED_CLEAN=1 npm run seed:notifications   # só remove a massa
 */
const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ path: path.resolve(__dirname, '../env/local.env') });
const mysql = require('mysql2/promise');
const { createHttpClient } = require('./automations/common/http');

const SCENARIO_PASSWORD = 'Senha123@';
const SCENARIO_ROLES = ['admin', 'coordinator', 'teacher'];
/** cenário → [quantidade de avisos, todos lidos?] */
const SCENARIOS = {
  pendencias: [0, false],
  avisos: [25, false],
  lidos: [12, true],
  vazio: [0, false],
};
const ROLE_LABEL = { admin: 'Admin', coordinator: 'Coordenador', teacher: 'Professor' };

const PREFIX = 'seed-notif-';
const PER_USER = Number(process.env.PER_USER || 14);
const ROLES = ['admin', 'coordinator', 'teacher'];

const COMMENTS = [
  'Que foto linda das crianças! Vamos marcar o próximo encontro no sítio do irmão João, liga pra mim: 92 99999-0000',
  'Parabéns pelo clubinho, mas achei a organização meio bagunçada hoje.',
  'Olha o Pedrinho ali no canto kkkkk',
  'Alguém sabe o endereço da casa da Maria? Quero levar um presente.',
  'Muito bom! Segue meu Instagram @tia.clubinho para mais fotos.',
  'Esse vídeo ficou incrível, Deus abençoe cada criança 🙏',
  'Não gostei da música escolhida.',
  'Compartilhem esse link: http://promo-exemplo.com',
  'A Ana Clara do 3º ano ficou com o rosto todo sujo de tinta haha',
  'Lindo demais! Quando vai ter outro?',
];
const REASONS = [
  'Contém telefone pessoal. Por segurança, não publicamos contatos.',
  'Comentário com tom de crítica pública; prefira conversar com a coordenação.',
  'Identifica criança pelo nome. Preservamos a identidade dos pequenos.',
  'Pede endereço de pessoa. Dados pessoais não são publicados.',
  'Divulgação de perfil pessoal não é permitida no feed.',
  'Reprovado por engano na revisão em lote (exemplo de motivo curto).',
  'Opinião pessoal fora do propósito do feed.',
  'Links externos não são permitidos.',
  'Menciona criança pelo nome e turma.',
  'Duplicado de outro comentário já publicado.',
];
/** Minutos atrás de cada aviso, por índice. */
const AGES_MIN = [1, 7, 45, 180, 600, 1500, 2900, 4400, 8000, 12000, 20000, 30000, 45000, 70000];

/**
 * Cria (se faltar) as contas de cenário pela API, para a senha e as regras de
 * cadastro serem as reais. Perfil incompleto de propósito: as pendências
 * aparecem no sininho.
 */
async function ensureScenarioUsers(db) {
  const api = createHttpClient();
  await api.login();
  const result = [];
  for (const role of SCENARIO_ROLES) {
    for (const scenario of Object.keys(SCENARIOS)) {
      const email = `notif.${role}.${scenario}@teste.clubinhonib.com`;
      let [[row]] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
      if (!row) {
        await api.request('post', '/users', {
          data: {
            name: `Notif ${ROLE_LABEL[role]} ${scenario}`,
            email,
            password: SCENARIO_PASSWORD,
            phone: '92999990000',
            role,
            active: true,
            completed: false,
            commonUser: true,
          },
        });
        [[row]] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
      }
      result.push({ id: row.id, email, scenario, role });
    }
  }
  return result;
}

function assertLocal() {
  const host = process.env.DB_HOST;
  if (!['localhost', '127.0.0.1'].includes(host) && process.env.ALLOW_REMOTE_SEED !== '1') {
    throw new Error(`DB_HOST=${host} não é local. Use ALLOW_REMOTE_SEED=1 se tiver certeza.`);
  }
}

async function main() {
  assertLocal();
  const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });
  try {
    // Avisos caem em cascata junto com o comentário.
    const [del] = await db.query('DELETE FROM feed_photo_comments WHERE requestId LIKE ?', [
      `${PREFIX}%`,
    ]);
    console.log(`Removidos ${del.affectedRows} comentários de seed anteriores.`);
    if (process.env.SEED_CLEAN === '1') return;

    const [media] = await db.query('SELECT id FROM media_items ORDER BY createdAt DESC LIMIT 20');
    if (!media.length) throw new Error('Nenhum media_item local para ancorar os comentários.');
    const [users] = await db.query(
      `SELECT id, name, role FROM users WHERE active = 1 AND role IN (${ROLES.map(() => '?').join(',')})`,
      ROLES
    );
    if (!users.length) throw new Error('Nenhum usuário ativo admin/coordinator/teacher.');
    const moderator = users.find((u) => u.role === 'admin') ?? users[0];

    let total = 0;
    async function seedNotices(user, count, allRead) {
      for (let i = 0; i < count; i += 1) {
        const commentId = crypto.randomUUID();
        const text = COMMENTS[i % COMMENTS.length];
        const reason = REASONS[i % REASONS.length];
        const age = AGES_MIN[i % AGES_MIN.length] + Math.floor(i / AGES_MIN.length) * 90000;
        const at = new Date(Date.now() - age * 60000);
        // ~metade lida, sempre os mais antigos; os 4 mais recentes ficam não lidos.
        const readAt =
          allRead || (i >= 4 && i % 2 === 0) ? new Date(at.getTime() + 3600000) : null;
        await db.query(
          `INSERT INTO feed_photo_comments
            (id, mediaId, authorId, requestId, text, status, moderationReason, moderatedById, reviewedAt, version, createdAt, updatedAt)
           VALUES (?, ?, ?, ?, ?, 'REJECTED', ?, ?, ?, 2, ?, ?)`,
          [commentId, media[i % media.length].id, user.id, `${PREFIX}${crypto.randomBytes(12).toString("hex")}`,
            text, reason, moderator.id, at, at, at]
        );
        await db.query(
          `INSERT INTO feed_photo_comment_notifications
            (id, recipientId, commentId, commentVersion, commentText, reason, readAt, createdAt, updatedAt)
           VALUES (?, ?, ?, 2, ?, ?, ?, ?, ?)`,
          [crypto.randomUUID(), user.id, commentId, text, reason, readAt, at, readAt ?? at]
        );
        total += 1;
      }
    }

    const scenarioIds = await ensureScenarioUsers(db);
    const scenarioSet = new Set(scenarioIds.map((u) => u.id));
    for (const user of users) {
      if (scenarioSet.has(user.id)) continue;
      await seedNotices(user, PER_USER, false);
    }
    console.log(`Avisos genéricos: ${PER_USER} por usuário ativo.`);
    for (const scenario of scenarioIds) {
      const [count, allRead] = SCENARIOS[scenario.scenario];
      await seedNotices(scenario, count, allRead);
      console.log(`  ${scenario.email.padEnd(48)} ${count} avisos${allRead ? ' (lidos)' : ''}`);
    }
    console.log(`Pronto: ${total} avisos para ${users.length} usuários.`);
  } finally {
    await db.end();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
