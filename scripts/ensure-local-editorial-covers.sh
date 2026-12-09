#!/usr/bin/env bash
set -euo pipefail

container="${1:?container do LocalStack}"
bucket="${2:?bucket local}"
app_dir="${3:?pasta do app}"
cards_dir="$app_dir/src/assets/cards"

install_cover() {
  local key="$1" source="$2" content_type="$3"
  if docker exec "$container" awslocal s3api head-object --bucket "$bucket" --key "$key" >/dev/null 2>&1; then
    return
  fi
  docker exec -i "$container" awslocal s3 cp - "s3://$bucket/$key" \
    --content-type "$content_type" --acl public-read < "$cards_dir/$source" >/dev/null
}

install_cover local/cards/card_meditacao.jpg card_versiculos.jpg image/jpeg
install_cover local/cards/card_imagens.jpg card_abertura_de_clubinho.jpg image/jpeg
install_cover local/cards/card_ideias.png card_trabalho_manual.png image/png
install_cover local/cards/card_videos.png card_video_aulas.png image/png
install_cover local/cards/card_documentos.png card_area_restrita.png image/png
