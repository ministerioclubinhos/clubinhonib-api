#!/usr/bin/env bash
# =============================================================================
# deploy-from-local.sh [--skip-build]
#
# Roda na SUA máquina (profile conta-aws), de dentro do repositório da API:
#   1. constrói a imagem ARM64 do commit atual (HEAD, em um worktree limpo, sem
#      tocar no seu working tree) e publica no ECR;
#   2. envia o deploy-clubinho.sh para a EC2 via SSM, que faz backup, aplica as
#      migrations, registra a migration base no primeiro deploy, recria só o
#      clubinho-api e confere as flags.
#
# Por que não o deploy-from-local.sh da super-stack: ele chama o deploy.sh
# direto, sem migrations nem flags, e aponta para um caminho de repositório que
# não existe mais.
#
# --skip-build reaproveita a imagem do HEAD que já está no ECR.
# =============================================================================
set -euo pipefail

PROFILE=conta-aws
REGION=us-east-1
ECR=614946928663.dkr.ecr.us-east-1.amazonaws.com
ECR_REPO=prod-clubinho-nib-api
STACK_TAG=super-stack-prod

ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT"
[ -f scripts/deploy/deploy-clubinho.sh ] || { echo "ERRO: rode dentro do repositório da API"; exit 1; }

SHA=$(git rev-parse --short=12 HEAD)
IMAGE="$ECR/$ECR_REPO:$SHA-arm64"
[ -z "$(git status --porcelain)" ] || echo "AVISO: há mudanças não commitadas; a imagem é só do commit $SHA."
echo ">> imagem: $IMAGE"

if [ "${1:-}" != "--skip-build" ]; then
  WT=$(mktemp -d /tmp/clubinho-build-XXXX)
  trap 'git worktree remove --force "$WT" 2>/dev/null || rm -rf "$WT"' EXIT
  git worktree add --detach "$WT" HEAD >/dev/null
  aws ecr get-login-password --region "$REGION" --profile "$PROFILE" \
    | docker login --username AWS --password-stdin "$ECR" >/dev/null
  nice -n 19 docker buildx build --platform linux/arm64 -f "$WT/DockerFile" -t "$IMAGE" --push "$WT"
else
  aws ecr describe-images --repository-name "$ECR_REPO" --image-ids imageTag="$SHA-arm64" \
    --profile "$PROFILE" --region "$REGION" >/dev/null \
    || { echo "ERRO: a imagem $SHA-arm64 não existe no ECR"; exit 1; }
fi

INSTANCE=$(aws ec2 describe-instances --profile "$PROFILE" --region "$REGION" \
  --filters "Name=tag:Project,Values=$STACK_TAG" "Name=instance-state-name,Values=running" \
  --query 'Reservations[].Instances[].InstanceId' --output text)
[ "$(echo "$INSTANCE" | wc -w)" = "1" ] || { echo "ERRO: esperada 1 instância running ($STACK_TAG), achei: '$INSTANCE'"; exit 1; }
echo ">> instância: $INSTANCE"

SCRIPT_B64=$(base64 -w0 scripts/deploy/deploy-clubinho.sh)
PARAMS=$(jq -n --arg c "echo $SCRIPT_B64 | base64 -d > /tmp/deploy-clubinho.sh && bash /tmp/deploy-clubinho.sh $IMAGE" \
  '{commands: [$c], executionTimeout: ["1500"]}')
CMD_ID=$(aws ssm send-command --profile "$PROFILE" --region "$REGION" \
  --document-name AWS-RunShellScript --instance-ids "$INSTANCE" \
  --comment "deploy clubinho $SHA" --parameters "$PARAMS" \
  --query 'Command.CommandId' --output text)
echo ">> comando SSM: $CMD_ID (acompanhando)"

STATUS=Pending
for _ in $(seq 1 300); do
  STATUS=$(aws ssm get-command-invocation --profile "$PROFILE" --region "$REGION" \
    --command-id "$CMD_ID" --instance-id "$INSTANCE" --query Status --output text 2>/dev/null || echo Pending)
  case "$STATUS" in Success|Failed|Cancelled|TimedOut) break ;; esac
  sleep 5
done
aws ssm get-command-invocation --profile "$PROFILE" --region "$REGION" \
  --command-id "$CMD_ID" --instance-id "$INSTANCE" \
  --query '[StandardOutputContent,StandardErrorContent]' --output text
echo ">> status: $STATUS"
[ "$STATUS" = "Success" ]
