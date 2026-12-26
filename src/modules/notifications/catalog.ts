import { NotificationType as T } from './types';
export const INBOX_COPY = {
  [T.CONTACT_RECEIVED]: [
    'Novo contato pelo site',
    'Confira a mensagem na fila de contatos.',
  ],
  [T.USER_REGISTRATION_PENDING]: [
    'Cadastro aguardando aprovação',
    'Confira os dados da conta antes de liberar o acesso.',
  ],
  [T.FEED_PHOTO_PENDING]: [
    'Fotos ou vídeos para revisar',
    'Confira o envio na fila de fotos dos clubinhos.',
  ],
  [T.FEED_COMMENT_PENDING]: [
    'Comentário para moderar',
    'Revise o comentário enviado ao feed.',
  ],
  [T.IDEA_PENDING]: [
    'Ideia compartilhada para revisar',
    'Abra a ideia e confira o conteúdo enviado.',
  ],
  [T.PLAY_SUBMISSION_PENDING]: [
    'Novo envio ao Clubinho Play',
    'Confira o vídeo antes de publicar.',
  ],
  [T.COMMENT_RECEIVED]: [
    'Novo depoimento',
    'Confira a mensagem na fila de comentários.',
  ],
  [T.FEEDBACK_RECEIVED]: [
    'Nova avaliação do site',
    'Consulte a avaliação enviada pela equipe.',
  ],
  [T.TEACHER_SELF_LINKED_CLUB]: [
    'Professor vinculou-se a um clubinho',
    'Confira a equipe na lista de professores.',
  ],
  [T.LESSON_GENERATION_COMPLETED]: [
    'Geração concluída',
    'A etapa solicitada está pronta para revisão.',
  ],
  [T.LESSON_GENERATION_FAILED]: [
    'Falha na geração da lição',
    'Abra a etapa para conferir o problema e tentar novamente.',
  ],
  [T.LESSON_SUBMITTED_FOR_REVIEW]: [
    'Lição enviada para revisão',
    'O material está aguardando avaliação.',
  ],
  [T.LESSON_STAGE_APPROVED]: [
    'Etapa aprovada',
    'Confira o andamento da revisão no Estúdio.',
  ],
  [T.LESSON_CHANGES_REQUESTED]: [
    'Revisão solicitou ajustes',
    'Abra a etapa para consultar as orientações.',
  ],
  [T.LESSON_PUBLISHED]: [
    'Lição publicada',
    'O material foi publicado pelo Estúdio.',
  ],
  [T.ACCOUNT_APPROVED]: [
    'Sua conta foi aprovada',
    'Seu acesso ao Clubinho está liberado.',
  ],
  [T.ROLE_CHANGED]: [
    'Seu perfil de acesso mudou',
    'Confira as permissões da sua conta.',
  ],
  [T.FEED_PHOTO_APPROVED]: [
    'Seu envio foi publicado',
    'As fotos ou vídeos já estão disponíveis no feed.',
  ],
  [T.FEED_PHOTO_REJECTED]: [
    'Seu envio não foi publicado',
    'Confira as orientações para enviar fotos e vídeos.',
  ],
  [T.FEED_COMMENT_APPROVED]: [
    'Seu comentário foi aprovado',
    'O comentário já está disponível no feed.',
  ],
  [T.PLAY_SUBMISSION_APPROVED]: [
    'Seu vídeo foi aprovado',
    'Assista ao vídeo no Clubinho Play.',
  ],
  [T.PLAY_SUBMISSION_REJECTED]: [
    'Seu vídeo não foi publicado',
    'Abra o aviso para consultar o motivo.',
  ],
  [T.TEACHER_CLUB_ASSIGNED]: [
    'Seu clubinho mudou',
    'Confira sua nova turma e os dados do vínculo.',
  ],
  [T.TEACHER_CLUB_UNASSIGNED]: [
    'Seu vínculo com o clubinho foi encerrado',
    'Confira os dados do seu perfil.',
  ],
  [T.COORDINATOR_CLUB_ASSIGNED]: [
    'Você recebeu um clubinho',
    'Confira os clubinhos sob sua responsabilidade.',
  ],
  [T.COORDINATOR_CLUB_UNASSIGNED]: [
    'Um clubinho saiu da sua coordenação',
    'Confira os vínculos do seu perfil.',
  ],
  [T.ACCEPTED_CHRIST_REGISTERED]: [
    'Nova decisão por Cristo',
    'Consulte o registro na área das crianças.',
  ],
  [T.WEEK_MATERIAL_PUBLISHED]: [
    'Novo material da semana',
    'Consulte o material para o próximo encontro.',
  ],
  [T.DOCUMENT_PUBLISHED]: [
    'Novo documento disponível',
    'Consulte os documentos da área do professor.',
  ],
  [T.INFORMATIVE_PUBLISHED]: [
    'Novo informativo',
    'Confira as orientações na área do professor.',
  ],
  [T.EVENT_CREATED]: [
    'Novo evento na agenda',
    'Confira a data e o local do encontro.',
  ],
  [T.EVENT_UPDATED]: ['Evento atualizado', 'Confira o que mudou na agenda.'],
  [T.EVENT_CANCELLED]: ['Evento cancelado', 'Consulte a agenda atualizada.'],
  [T.CLUB_DAY_CANCELLED]: [
    'Dia sem Clubinho',
    'Confira a data da suspensão das atividades.',
  ],
  [T.MISSING_PAGELA_REMINDER]: [
    'Pagela pendente',
    'Confira a semana e complete os registros do clubinho.',
  ],
  [T.COORDINATOR_WEEKLY_SUMMARY]: [
    'Resumo semanal disponível',
    'Confira a situação dos seus clubinhos.',
  ],
} as const;
export const GROUPED_TYPES = new Set<T>([
  T.CONTACT_RECEIVED,
  T.USER_REGISTRATION_PENDING,
  T.FEED_PHOTO_PENDING,
  T.FEED_COMMENT_PENDING,
  T.IDEA_PENDING,
  T.PLAY_SUBMISSION_PENDING,
  T.COMMENT_RECEIVED,
  T.FEEDBACK_RECEIVED,
  T.TEACHER_SELF_LINKED_CLUB,
]);
export const FEED_TYPES = [
  T.FEED_COMMENT_PENDING,
  T.FEED_COMMENT_APPROVED,
  T.FEED_PHOTO_PENDING,
  T.FEED_PHOTO_APPROVED,
  T.FEED_PHOTO_REJECTED,
];
export const ADMIN_TYPES = new Set<T>([
  ...GROUPED_TYPES,
  T.LESSON_GENERATION_FAILED,
  T.LESSON_SUBMITTED_FOR_REVIEW,
  T.LESSON_STAGE_APPROVED,
  T.LESSON_CHANGES_REQUESTED,
  T.LESSON_PUBLISHED,
]);
export const BROADCAST_TYPES = new Set<T>([
  T.WEEK_MATERIAL_PUBLISHED,
  T.DOCUMENT_PUBLISHED,
  T.INFORMATIVE_PUBLISHED,
  T.EVENT_CREATED,
  T.EVENT_UPDATED,
  T.EVENT_CANCELLED,
  T.CLUB_DAY_CANCELLED,
]);
