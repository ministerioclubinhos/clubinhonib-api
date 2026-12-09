import { DOCUMENT_ROUTE_IMAGE_URL } from 'src/modules/documents/constants';
import { MEDITATION_ROUTE_IMAGE_URL } from 'src/modules/meditations/constants';
import { IDEAS_PAGE_ROUTE_IMAGE_URL } from 'src/modules/pages/ideas-page/constants';
import { IMAGE_PAGE_ROUTE_IMAGE_URL } from 'src/modules/pages/image-page/constants';
import { VIDEO_PAGE_ROUTE_IMAGE_URL } from 'src/modules/pages/video-page/constants';
import { WEEK_MATERIAL_ENTITY_TYPE } from 'src/modules/pages/week-material-page/constants';
import { resolveLocalWeekMaterialRouteImage } from 'src/modules/pages/week-material-page/week-material-route-image.utils';
import type { AwsS3Service } from 'src/shared/providers/aws/aws-s3.service';

/**
 * Capa padrão de produção → objeto equivalente que `run.sh local` publica no
 * LocalStack (`scripts/ensure-local-editorial-covers.sh`).
 */
export const LOCAL_DEFAULT_ROUTE_COVER_KEYS: Readonly<Record<string, string>> =
  {
    [IMAGE_PAGE_ROUTE_IMAGE_URL]: 'local/cards/card_imagens.jpg',
    [VIDEO_PAGE_ROUTE_IMAGE_URL]: 'local/cards/card_videos.png',
    [IDEAS_PAGE_ROUTE_IMAGE_URL]: 'local/cards/card_ideias.png',
    [MEDITATION_ROUTE_IMAGE_URL]: 'local/cards/card_meditacao.jpg',
    [DOCUMENT_ROUTE_IMAGE_URL]: 'local/cards/card_documentos.png',
  };

type LocalCoverS3 = Pick<AwsS3Service, 'localObjectUrl' | 'isLocalObjectUrl'>;

/**
 * Capa que a stack local deve exibir para a rota, ou `null` para manter a
 * gravada.
 *
 * Só age com endpoint S3 local configurado: em produção `localObjectUrl`
 * devolve `null` e nada muda. Materiais semanais seguem a regra própria (toda
 * capa fora do LocalStack vira o card local); nos demais tipos só as capas
 * padrão de produção são trocadas e endereços personalizados mantêm o valor.
 */
export function resolveLocalRouteCover(
  s3: LocalCoverS3,
  entityType: string,
  image: string | null | undefined,
): string | null {
  if (entityType === String(WEEK_MATERIAL_ENTITY_TYPE)) {
    return resolveLocalWeekMaterialRouteImage(s3, image);
  }
  const key = image ? LOCAL_DEFAULT_ROUTE_COVER_KEYS[image] : undefined;
  return key ? s3.localObjectUrl(key) : null;
}
