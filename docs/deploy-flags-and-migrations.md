# Deploy: migrations e feature flags

Mapa para o primeiro deploy da versão nova sobre o banco de produção
(`e17a8ad` → atual). Complementa o
[runbook de migrations](deploy-migrations-runbook.md).

## Como as flags nascem

- A tabela `feature_flags` de produção tem **0 linhas**. No primeiro boot a API
  cria as 62 flags de fábrica (`DEFAULT_FEATURE_FLAGS`), com o valor do código.
  Flag que já existe nunca é sobrescrita; o que a administração ajustar depois
  vale mais que o código.
- **E-mail:** as 27 flags `email_*` nascem **desligadas**, exceto
  `email_password_recovery` (ligada). Flag ausente no banco também vale desligada
  (só a recuperação de senha envia). Ligar um aviso é um ato no painel, e leva
  até 1 minuto para valer (cache).
- A migration `AlignSchemaBeforeClubMeetingRecurrenceWindow` troca a coluna
  `feature_flags.environment` por `target_roles` (json): o conteúdo antigo da
  coluna se perde, e hoje a tabela está vazia.
- O gate de várias flags existe só no front (`children_area`, `club_control`,
  `statistics`); a API as guarda apenas onde indicado abaixo.

## Migration → recurso → flag

| Migration | Recurso | Flag (nasce) | Gate na API |
|---|---|---|---|
| `AddUserNoticesUnsubscribedAt` | descadastro de avisos por e-mail | `email_*` (desligadas) | sim, em todo envio |
| `ClubMeetingRecurrenceWindow`, `ClubExceptionRecurrenceOptIn`, `ClubMeetingDaysFollowClub` | agenda recorrente dos clubes | `club_control` (ligada, admin), `club_weekly_summary` (ligada) | `club_weekly_summary` |
| `PersistAiLessonGenerationJobs`, `AddLessonPublicationRecoveryAndOrigin`, `ScopeLessonPromptPreferencesByCategory`, `AddLessonCategoryAndSpecialContext`, `AddLessonCoverImage` | Estúdio de lições (IA) | nenhuma; `special_family_day` (desligada) | provedor em modo configurado, fila Redis |
| `AddFeedPhotoComments` | comentários no feed de fotos | `clubinho_feed` (ligada), `comment_moderation` (ligada) | sim |
| `AddPhotoCommentNotifications` | central de notificações | `notification_center_v2` (**desligada**) | sim |
| `AddClubinhoMediaAuthor`, `AddImageSectionCelebrations` | autoria e celebrações em galerias | `club_photo_upload` (ligada) | não |
| `AddIdeasSectionAiEnhancements`, `AddIdeaAiTargetedRegeneration`, `AddIdeaAiEditableDocument` | melhoria de ideias por IA | `idea_ai_enhancement` (**desligada**) | sim, e o job |
| `AddClubinhoPlay` | Clubinho Play (vídeos) | `clubinho_play` (**ligada**) | sim |
| `AddPlaySubmissions` | envio de vídeos ao Play | `play_submissions` (**ligada**) | sim |
| `AlignSchemaWithCurrentEntities` | crianças, pagelas, cristãos aceitos (auditoria), Play (categorias, favoritos, progresso), `ai_provider_settings` | `children_area` (**desligada**), `accepted_christs` (ligada) | só no front |

## O que muda para o usuário ao subir

Ligadas por padrão, com o recurso funcionando no mesmo dia: Clubinho Play e envio
de vídeos (a tabela começa vazia), comentários e moderação do feed, controle dos
clubes e resumo semanal, estatísticas.

Desligadas por padrão (precisam ser ligadas no painel): área das crianças
(`children_area`), melhoria de ideias por IA, central de notificações nova,
notificações do navegador, todos os e-mails exceto recuperação de senha.

## Pontos de atenção antes de ligar

1. **E-mail:** o `clubinho.env` de produção ainda não tem `SMTP_*`, `MAIL_FROM_*`,
   `SITE_BASE_URL` e `EMAIL_UNSUBSCRIBE_SECRET`. Sem eles nem a recuperação de
   senha envia.
2. **IA:** `idea_ai_enhancement` e o Estúdio dependem de `REDIS_URL` (já gravado
   em produção, banco `/2`) e de a `clubinho-api` entrar na rede `cache-net`.
3. **Crianças:** dados sensíveis; ligar `children_area` só depois de conferir
   papéis e clubes dos usuários.
