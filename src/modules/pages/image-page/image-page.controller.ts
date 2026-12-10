import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { Request } from 'express';

import { JwtAuthGuard } from 'src/core/auth/guards/jwt-auth.guard';
import { AdminRoleGuard } from 'src/core/auth/guards/role-guard';
import { AuthContextService } from 'src/core/auth/services/auth-context.service';
import { AuthRequest } from 'src/core/auth/auth.types';

import { CreateImagePageDto } from './dto/create-image.dto';
import { UpdateImagePageDto } from './dto/update-image.dto';
import { ImagePageResponseDto } from './dto/image-page-response.dto';
import { ImagePageSummaryDto } from './dto/image-page-summary.dto';
import { PaginatedImageSectionResponseDto } from './dto/paginated-image-section.dto';
import { QueryImagePagesDto } from './dto/query-image-pages.dto';
import { Paginated } from 'src/shared/dto/paginated.dto';
import { QueryImageSectionsDto } from './dto/query-image-sections.dto';
import { ImagePageCreateService } from './services/create-image-page.service';
import { ImagePageGetService } from './services/get-image-page.service';
import { ImagePageUpdateService } from './services/update-image-page.service';
import { ImagePageDeleteService } from './services/delete-image-page.service';
import { UpdateImageSectionCelebrationService } from './services/update-image-section-celebration.service';
import { ImageSectionCelebrationResponseDto } from './dto/image-section-celebration-response.dto';
import { buildFilesDict, parseAndValidatePayload } from './utils';
import { IMAGE_PAGE_PAYLOAD_FIELD } from './constants';

@Controller('image-pages')
export class ImageController {
  private readonly logger = new Logger(ImageController.name);

  constructor(
    private readonly createService: ImagePageCreateService,
    private readonly deleteService: ImagePageDeleteService,
    private readonly getService: ImagePageGetService,
    private readonly updateService: ImagePageUpdateService,
    private readonly authContext: AuthContextService,
    private readonly celebrationService: UpdateImageSectionCelebrationService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @UseGuards(JwtAuthGuard)
  @Post(':id/sections/:sectionId/celebrations/toggle')
  async toggleCelebration(
    @Param('id', ParseUUIDPipe) pageId: string,
    @Param('sectionId', ParseUUIDPipe) sectionId: string,
    @Req() request: AuthRequest,
  ): Promise<ImageSectionCelebrationResponseDto> {
    return this.celebrationService.toggle(
      pageId,
      sectionId,
      request.user.userId,
    );
  }

  @UseGuards(JwtAuthGuard, AdminRoleGuard)
  @Post()
  @UseInterceptors(AnyFilesInterceptor())
  async create(
    @UploadedFiles() files: Express.Multer.File[],
    @Body(IMAGE_PAGE_PAYLOAD_FIELD) raw: string,
  ): Promise<ImagePageResponseDto> {
    this.logger.debug('POST /image-pages');

    const dto = await parseAndValidatePayload(raw, CreateImagePageDto);

    return this.createService.createImagePage(dto, buildFilesDict(files));
  }

  @UseGuards(JwtAuthGuard, AdminRoleGuard)
  @Patch(':id')
  @UseInterceptors(AnyFilesInterceptor())
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: Express.Multer.File[],
    @Body(IMAGE_PAGE_PAYLOAD_FIELD) raw: string,
  ): Promise<ImagePageResponseDto> {
    this.logger.debug(`PATCH /image-pages/${id}`);

    const dto = await parseAndValidatePayload(raw, UpdateImagePageDto);

    return this.updateService.updateImagePage(id, dto, buildFilesDict(files));
  }

  /**
   * Listagem do painel. Exige sessão: é o inventário administrativo das
   * galerias, inclusive das que não estão publicadas.
   */
  @UseGuards(JwtAuthGuard)
  @Get()
  async findAll(
    @Query() query: QueryImagePagesDto,
  ): Promise<Paginated<ImagePageSummaryDto>> {
    this.logger.debug('GET /image-pages');
    return this.getService.findAllPaginated(query);
  }

  @Get(':id/sections')
  async getPaginatedSections(
    @Param('id', ParseUUIDPipe) pageId: string,
    @Query() query: QueryImageSectionsDto,
    @Req() request: Request,
  ): Promise<PaginatedImageSectionResponseDto> {
    this.logger.debug(`GET /image-pages/${pageId}/sections`);

    // Ler a sessão é transporte; a regra de visibilidade fica no caso de uso,
    // que recebe apenas o booleano.
    const includePrivate = await this.authContext.isLoggedIn(request);
    const currentUserId = await this.authContext.getUserId(request);

    return this.getService.findSectionsPaginated(
      pageId,
      query,
      includePrivate,
      currentUserId,
    );
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: Request,
  ): Promise<ImagePageResponseDto> {
    this.logger.debug(`GET /image-pages/${id}`);
    const includePrivate = await this.authContext.isLoggedIn(request);
    return this.getService.findOne(id, includePrivate);
  }

  @UseGuards(JwtAuthGuard, AdminRoleGuard)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    this.logger.debug(`DELETE /image-pages/${id}`);
    await this.deleteService.removePage(id);
  }
}
