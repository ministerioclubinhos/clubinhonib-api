#!/usr/bin/env bash
# =============================================================================
# deploy-clubinho.sh <imagem-completa>
#
# Roda NA EC2 (enviado pelo GitHub Actions via SSM). Mexe só no Clubinho:
# o banco `DB_NAME` do clubinho.env e o serviço `clubinho-api`. Nada de
# orfanato, voto, juri, caddy ou do Valkey.
#
# Ordem (qualquer falha antes do passo 6 para o deploy com o container antigo
# ainda no ar):
#   1. backup do MySQL (backup-dbs.sh -> S3)
#   2. pull da imagem nova
#   3. cria a tabela `migrations` (se ainda não existe)
#   4. registra a migration base como aplicada, SÓ no primeiro deploy sobre um
#      banco que já tem o schema (produção nasceu do synchronize)
#   5. aplica as migrations pendentes e confere: 0 pendentes, schema == entidades
#   6. recria o clubinho-api (deploy.sh) e espera a saúde
#   7. confere as flags semeadas no boot e a rede do Valkey
# Se o passo 6 falhar, volta o container para a imagem anterior (o banco fica
# como está: as migrations são só aditivas).
# =============================================================================
set -euo pipefail
export AWS_RETRY_MODE=standard AWS_MAX_ATTEMPTS=5

IMAGE="${1:?uso: deploy-clubinho.sh <imagem-completa>}"

BASE=/opt/super-stack
ENVFILE=/mnt/data/env/clubinho.env
IMAGES_ENV=/mnt/data/env/images.env
NET=super-stack_nib-net
CONTAINER=super-stack-clubinho-api-1
BASELINE_TS=1788000000000
BASELINE_NAME=ProductionBaseline1788000000000
MIN_FLAGS=60

# shellcheck disable=SC1091
source "$BASE/scripts/lib.sh"
load_context
export COMPOSE_PROFILES
# shellcheck disable=SC1091
source /mnt/data/env/databases.env

exec 9>/var/run/clubinho-deploy.lock
flock -n 9 || { echo "ERRO: já existe um deploy do clubinho em andamento"; exit 1; }

step() { echo; echo "=== $* ($(date -u +%H:%M:%SZ))"; }
fail() { echo "ERRO: $*" >&2; exit 1; }

DB_NAME=$(grep -E '^DB_NAME=' "$ENVFILE" | head -1 | cut -d= -f2-)
[ -n "$DB_NAME" ] || fail "DB_NAME ausente em $ENVFILE"

sql() {
  $COMPOSE exec -T -e MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql \
    mysql -uroot -N -B "$DB_NAME" -e "$1"
}

# CLI do TypeORM dentro da imagem NOVA, na rede do MySQL, com o env do clubinho.
typeorm() {
  docker run --rm --network "$NET" --env-file "$ENVFILE" \
    -e ENV_FILE=/dev/null -e DB_MIGRATION_ALLOW_REMOTE=true \
    -e NODE_OPTIONS=--max-old-space-size=384 \
    --memory 768m --cpus 1 "$IMAGE" \
    node node_modules/typeorm/cli.js -d dist/src/database/data-source.js "$@"
}

PREVIOUS_IMAGE=$(grep -E '^CLUBINHO_IMAGE=' "$IMAGES_ENV" 2>/dev/null | cut -d= -f2- || true)
echo "imagem atual:  ${PREVIOUS_IMAGE:-<nenhuma>}"
echo "imagem nova:   $IMAGE"
echo "banco:         $DB_NAME"

step "1/7 backup do MySQL"
"$BASE/scripts/backup-dbs.sh" scheduled

step "2/7 pull da imagem"
aws ecr get-login-password --region us-east-1 \
  | docker login --username AWS --password-stdin "$ECR_REGISTRY" >/dev/null
docker pull --quiet "$IMAGE" >/dev/null
docker run --rm "$IMAGE" test -f dist/src/database/data-source.js \
  || fail "a imagem não tem o DataSource compilado"

step "3/7 tabela migrations"
typeorm migration:show >/dev/null 2>&1 || true
TABLE=$(sql "select count(*) from information_schema.tables where table_schema='$DB_NAME' and table_name='migrations'")
[ "$TABLE" = "1" ] || fail "a tabela migrations não foi criada"

step "4/7 migration base"
HAS_SCHEMA=$(sql "select count(*) from information_schema.tables where table_schema='$DB_NAME' and table_name='users'")
REGISTERED=$(sql "select count(*) from migrations")
if [ "$HAS_SCHEMA" -ge 1 ] && [ "$REGISTERED" = "0" ]; then
  echo "banco já tem o schema e nenhuma migration registrada: registrando a base como aplicada"
  sql "insert into migrations (\`timestamp\`, \`name\`) values ($BASELINE_TS, '$BASELINE_NAME')"
else
  echo "nada a registrar (schema existente: $HAS_SCHEMA, migrations registradas: $REGISTERED)"
fi

step "5/7 migrations"
typeorm migration:run
PENDING=$(typeorm migration:show 2>&1 | grep -c '^\[ \]' || true)
[ "$PENDING" = "0" ] || fail "$PENDING migration(s) pendente(s) depois do run"
typeorm migration:generate --check --dryrun /tmp/SchemaCheck 2>&1 | tail -1 \
  | grep -q "No changes in database schema were found" \
  || fail "o schema do banco difere das entidades da imagem"
echo "migrations: $(sql 'select count(*) from migrations') registradas, 0 pendentes, schema == entidades"

step "6/7 recriando o clubinho-api"
rollback() {
  echo "FALHOU: voltando o container para ${PREVIOUS_IMAGE:-<sem imagem anterior>}" >&2
  [ -n "$PREVIOUS_IMAGE" ] && "$BASE/scripts/deploy.sh" clubinho "$PREVIOUS_IMAGE" || true
  exit 1
}
"$BASE/scripts/deploy.sh" clubinho "$IMAGE" || rollback
HEALTHY=0
for _ in $(seq 1 36); do
  if docker exec "$CONTAINER" wget -qO- http://127.0.0.1:3000/health 2>/dev/null | grep -q '"ok"'; then
    HEALTHY=1; break
  fi
  sleep 5
done
[ "$HEALTHY" = "1" ] || { echo "a API não ficou saudável em 3 minutos" >&2; docker logs --tail 40 "$CONTAINER" >&2 || true; rollback; }
echo "API saudável"

step "7/7 flags e Valkey"
for _ in $(seq 1 12); do
  FLAGS=$(sql "select count(*) from feature_flags")
  [ "$FLAGS" -ge "$MIN_FLAGS" ] && break
  sleep 5
done
[ "$FLAGS" -ge "$MIN_FLAGS" ] || fail "só $FLAGS flags semeadas (esperado >= $MIN_FLAGS)"
EMAIL_ON=$(sql "select group_concat(\`key\`) from feature_flags where \`key\` like 'email\\_%' and enabled = 1")
case "$EMAIL_ON" in
  "email_password_recovery,email_password_changed" | "email_password_changed,email_password_recovery") ;;
  *) fail "flags de e-mail ligadas: '${EMAIL_ON:-nenhuma}' (esperado email_password_recovery,email_password_changed)" ;;
esac
echo "flags: $FLAGS no banco; e-mail ligado: $EMAIL_ON"

docker inspect "$CONTAINER" --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' | grep -q cache-net \
  || echo "AVISO: o clubinho-api não está na rede cache-net: a fila de IA não alcança o Valkey" >&2
docker exec "$CONTAINER" node -e "
const Redis=require('ioredis');const r=new Redis(process.env.REDIS_URL,{lazyConnect:true,connectTimeout:3000,maxRetriesPerRequest:0,retryStrategy:()=>null});
r.connect().then(()=>r.ping()).then(p=>{console.log('valkey:',p);r.disconnect()}).catch(e=>{console.log('AVISO: valkey inacessível:',e.message);process.exit(0)})" || true

step "deploy concluído: $IMAGE"
