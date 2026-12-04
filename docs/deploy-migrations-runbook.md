# Deploy da API: migrations e prontidão de produção

> Ensaio de 2026-12-04, contra o backup agendado mais recente do S3
> (`s3://super-stack-db-backups-prod/mysql/scheduled/`), restaurado só no
> MySQL local. Nada foi alterado em produção.

## Estado de produção encontrado

- O banco `clubinho-nib-prod` foi mantido pelo antigo `synchronize` (padrão
  `true`): **não existe a tabela `migrations`**. O schema de produção é igual às
  entidades do commit que roda lá (`e17a8ad`).
- Produção está atrás das entidades atuais: 21 tabelas e várias colunas novas
  (crianças, pagelas, Estúdio, Play, ...).
- O banco tem collation padrão `utf8mb4_unicode_ci`, mas as 31 tabelas são
  `utf8mb4_0900_ai_ci`: tabela nova com FK para tabela antiga falha.
- `events.date` é `DATE` em produção e `varchar(255)` nas entidades; o CLI
  trocaria a coluna e apagaria as 7 datas.

## Cadeia de migrations

| Timestamp | Migration | Origem |
|---|---|---|
| 1788000000000 | `ProductionBaseline` | CLI, a partir das entidades do commit de produção, banco vazio. **Reproduz produção exatamente** (colunas, índices, FKs). Em produção só é registrada, não executada. |
| 1788000000001 | `ProductionPrerequisites` | Manual (o CLI não gera): collation do banco e `events.date` sem perda. Idempotente. |
| 1788487683714 … 1795434850193 | as 18 migrations existentes | Intactas. |
| 1788694137463 | `AlignSchemaBeforeClubMeetingRecurrenceWindow` | CLI. A nº 2 supunha colunas e FK de `events` que produção não tinha. |
| 1790467199999 | `AlignSchemaBeforePersistAiLessonGenerationJobs` | CLI. A nº 5 supunha as tabelas do Estúdio, que nenhuma migration criava. |
| 1796423099372 | `AlignSchemaWithCurrentEntities` | CLI. Mudanças de entidade que nunca ganharam migration. 32 comandos, nenhum destrutivo. |

Resultado do ensaio (backup de 2026-12-04T18:02Z, 792 usuários, 75 crianças,
126 clubes): 22 migrations aplicam sem erro, `migration:generate --check`
responde "No changes", 0 pendentes, contagens e datas dos eventos idênticas,
reverter a última e reaplicar funciona.

## Procedimento em produção (não executado)

1. Backup manual antes: `/opt/super-stack/scripts/backup-dbs.sh` na EC2 (o
   agendado roda a cada 6 h). **Nunca** `restore-db.sh` fora de um desastre: ele
   restaura em cima do MySQL de produção.
2. Rodar o CLI **compilado** (a imagem só tem `dist`), com a rede do MySQL e
   `DB_MIGRATION_ALLOW_REMOTE=true` (sem ela o DataSource recusa host remoto):
   `node node_modules/typeorm/cli.js -d dist/src/database/data-source.js <comando>`.
3. `migration:show`: cria a tabela `migrations` (23 pendentes).
4. Registrar só a baseline:
   `INSERT INTO migrations (timestamp, name) VALUES (1788000000000, 'ProductionBaseline1788000000000');`
5. `migration:run`: aplica as 22 restantes.
6. Subir a imagem nova (`deploy.sh clubinho <imagem>`), nunca antes.

Antes de aplicar, conferir: `SELECT COUNT(*) FROM feature_flags` (a tabela
perde a coluna `environment`, vazia hoje) e que não há migration pendente
diferente das 23.

## Lacunas do deploy atual (a resolver antes de um deploy real)

1. **Nenhum passo roda migration.** `deploy.sh` só puxa a imagem e recria
   `clubinho-api` (`--no-deps`, bancos intocados). A aplicação também não roda
   migration ao subir (`migrationsRun: false`) e não sincroniza (`synchronize:
   false`). Sem um passo explícito, a imagem nova sobe contra o schema antigo.
2. **Valkey compartilhado fora do alcance.** No compose, `clubinho-api` está só
   em `edge` e `nib-net`; o Valkey está em `cache-net`. Falta `cache-net` no
   serviço (e `depends_on` do Valkey).
3. **`clubinho.env` de produção sem `REDIS_URL`, `AI_QUEUE_PREFIX=clubinho` e `AWS_S3_ROLE_ARN=arn:aws:iam::697760557838:role/clubinho-api-storage`** (sem a role, a API usa a role da instância e o bucket da conta clubinho responde AccessDenied). Sem
   `REDIS_URL` a API usa `redis://127.0.0.1:6379/0` dentro do container e a fila
   de IA fica indisponível. Faltam no arquivo (comparado a `prod.env.example`):
   `REDIS_URL`, `AI_QUEUE_*` (menos prefixo), `AI_LESSONS_MAX_CONCURRENT_GENERATIONS`,
   `AI_PROVIDER_SETTINGS_ENCRYPTION_KEY`, `LLM_PROVIDER`, `OPENAI_*`, `GEMINI_*`,
   `SMTP_*`, `MAIL_FROM_*`, `SITE_BASE_URL`, `EMAIL_UNSUBSCRIBE_SECRET`,
   `SCHEDULER_ENABLED`, `OBS_*`, `AUDIT_*`, `LOG_DYNAMODB_TABLE_NAME`,
   `PDF_CONVERSION_MAX_CONCURRENCY`.
4. **Política de memória do Valkey.** Compartilhado por todas as apps, sem
   senha (`default on nopass ~* +@all`), `maxmemory 128mb` e `allkeys-lru`. O
   BullMQ exige `noeviction` (com LRU ele pode perder jobs da própria fila) e os
   pedidos de IA podem carregar imagens de até 96 MB, o que pode despejar chaves
   dos outros projetos. Decisão de infraestrutura.
5. **`scripts/deploy-ecs-prod.sh` é legado e perigoso**: aponta para ECS
   (`desired-count 1`) e sobrescreve `prod.env` nas instâncias via SSM com o
   arquivo local. O deploy real é o workflow `deploy-prod.yml`.

## Chaves no Valkey

Todas as chaves da API usam o prefixo `clubinho:` (`AI_QUEUE_PREFIX=clubinho`; qualquer valor que não comece com `clubinho` derruba a fila): o
BullMQ (`clubinho:llm-requests:*`), `clubinho:llm-producer:*`,
`clubinho:llm-cancel:*`, `clubinho:llm-result:*` e
`clubinho:lesson-generation:*`. O código não usa `FLUSHDB`, `FLUSHALL`, `KEYS`,
`obliterate` nem `clean`. Hoje o banco 0 do Valkey de produção tem os prefixos
`connection`, `juripilot`, `case_diagnostic`, `analytics`, `briefing` e
`office_task_suggestions`: nenhum colide com `clubinho`. Para isolar mais, usar
um banco próprio na URL (`REDIS_URL=redis://valkey:6379/2`).
