import { DOCUMENT_ROUTE_IMAGE_URL } from 'src/modules/documents/constants';
import { MEDITATION_ROUTE_IMAGE_URL } from 'src/modules/meditations/constants';
import { IDEAS_PAGE_ROUTE_IMAGE_URL } from 'src/modules/pages/ideas-page/constants';
import { IMAGE_PAGE_ROUTE_IMAGE_URL } from 'src/modules/pages/image-page/constants';
import { VIDEO_PAGE_ROUTE_IMAGE_URL } from 'src/modules/pages/video-page/constants';
import { WEEK_MATERIAL_ROUTE_IMAGE_URL } from 'src/modules/pages/week-material-page/constants';

import { resolveLocalRouteCover } from './route-cover.utils';

const ENDPOINT = 'http://localhost:4566/clubinho-nib-storage';
const localS3 = {
  localObjectUrl: (key: string) => `${ENDPOINT}/${key}`,
  isLocalObjectUrl: (url: string) => url.startsWith(ENDPOINT),
};
const remoteS3 = {
  localObjectUrl: () => null,
  isLocalObjectUrl: () => false,
};

describe('resolveLocalRouteCover', () => {
  it.each([
    ['ImagesPage', IMAGE_PAGE_ROUTE_IMAGE_URL, 'local/cards/card_imagens.jpg'],
    ['VideosPage', VIDEO_PAGE_ROUTE_IMAGE_URL, 'local/cards/card_videos.png'],
    ['IdeasPage', IDEAS_PAGE_ROUTE_IMAGE_URL, 'local/cards/card_ideias.png'],
    [
      'Meditation',
      MEDITATION_ROUTE_IMAGE_URL,
      'local/cards/card_meditacao.jpg',
    ],
    ['Document', DOCUMENT_ROUTE_IMAGE_URL, 'local/cards/card_documentos.png'],
    [
      'WeekMaterialsPage',
      WEEK_MATERIAL_ROUTE_IMAGE_URL,
      'local/cards/card_materiais.png',
    ],
  ])(
    'troca a capa padrão de %s pelo objeto do LocalStack',
    (type, image, key) => {
      const cover = resolveLocalRouteCover(localS3, type, image);
      expect(cover).toBe(`${ENDPOINT}/${key}`);
      expect(cover).not.toContain('amazonaws.com');
    },
  );

  it('mantém endereços personalizados que não são capa padrão', () => {
    const custom = 'https://exemplo.org/capa.png';
    expect(resolveLocalRouteCover(localS3, 'ImagesPage', custom)).toBeNull();
    expect(resolveLocalRouteCover(localS3, 'Informative', '')).toBeNull();
  });

  it('não altera nada sem endpoint S3 local (produção)', () => {
    expect(
      resolveLocalRouteCover(
        remoteS3,
        'ImagesPage',
        IMAGE_PAGE_ROUTE_IMAGE_URL,
      ),
    ).toBeNull();
    expect(
      resolveLocalRouteCover(
        remoteS3,
        'VideosPage',
        VIDEO_PAGE_ROUTE_IMAGE_URL,
      ),
    ).toBeNull();
  });
});
