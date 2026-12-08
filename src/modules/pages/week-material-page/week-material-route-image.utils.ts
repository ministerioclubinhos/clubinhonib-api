import type { AwsS3Service } from 'src/shared/providers/aws/aws-s3.service';
import { WEEK_MATERIAL_LOCAL_ROUTE_IMAGE_KEY } from './constants';

export function resolveLocalWeekMaterialRouteImage(
  s3: Pick<AwsS3Service, 'localObjectUrl' | 'isLocalObjectUrl'>,
  candidate?: string | null,
): string | null {
  const fallback = s3.localObjectUrl(WEEK_MATERIAL_LOCAL_ROUTE_IMAGE_KEY);
  if (!fallback) return null;
  return candidate && s3.isLocalObjectUrl(candidate) ? candidate : fallback;
}
