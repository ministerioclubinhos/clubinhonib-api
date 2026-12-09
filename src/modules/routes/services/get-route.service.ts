import { Injectable, Logger } from '@nestjs/common';

import { GetMeditationService } from 'src/modules/meditations/services/get-meditation.service';
import { AwsS3Service } from 'src/shared/providers/aws/aws-s3.service';

import { RouteRepository } from '../route-page.repository';
import { RouteEntity } from '../route-page.entity';
import { resolveLocalRouteCover } from '../route-cover.utils';

@Injectable()
export class GetRouteService {
  private readonly logger = new Logger(GetRouteService.name);

  constructor(
    private readonly routeRepo: RouteRepository,
    private readonly getMeditationService: GetMeditationService,
    private readonly s3: AwsS3Service,
  ) {}

  /**
   * Todas as rotas, mais os dias da meditação da semana.
   *
   * Os dias não têm linha na tabela: são derivados da meditação vigente e
   * entram na lista para o site montar a navegação sem uma segunda chamada.
   */
  async findAllRoutes(): Promise<RouteEntity[]> {
    const meditation = await this.getMeditationService.getThisWeekMeditation();
    const routes = (await this.routeRepo.findAllRoutes()).map((route) =>
      this.withLocalCover(route),
    );

    if (!meditation) return routes;

    const diasDaMeditacao = meditation.days.map(
      (day) =>
        ({
          id: day.id,
          title: day.topic,
          subtitle: day.verse,
          description: day.verse,
          path: day.day,
          public: false,
          current: false,
          image: meditation.media?.url,
          idToFetch: meditation.id,
          entityType: 'MeditationDay',
          entityId: meditation.id,
          type: 'page',
          createdAt: new Date(),
          updatedAt: new Date(),
        }) as RouteEntity,
    );

    return [...routes, ...diasDaMeditacao];
  }

  async findById(id: string): Promise<RouteEntity | null> {
    const route = await this.routeRepo.findById(id);
    return route ? this.withLocalCover(route) : null;
  }

  /** Na stack local, troca a capa padrão de produção pela do LocalStack sem regravar a rota. */
  private withLocalCover(route: RouteEntity): RouteEntity {
    const image = resolveLocalRouteCover(
      this.s3,
      route.entityType,
      route.image,
    );
    return image && image !== route.image ? { ...route, image } : route;
  }

  /** A rota de uma entidade, ou `null` quando ela não tem rota. */
  async findRouteByEntityId(entityId: string): Promise<RouteEntity | null> {
    const route = await this.routeRepo.findByEntityId(entityId);

    if (!route) {
      this.logger.warn(`Nenhuma rota para entityId=${entityId}`);
    }

    return route;
  }
}
