import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { ActivityEntry, Category, DocumentDetail, DocumentSummary } from '@vellum/shared';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { CurrentUser, ReqContext, RequirePermissions } from '../common/decorators';
import { ParseIdPipe } from '../common/pipes';
import type { Paginated } from '../common/utils/pagination';
import { AppConfigService } from '../config/app-config.service';
import { ActivityQueryDto } from '../activity-logs/dto/activity-query.dto';
import { CategoriesService } from './categories.service';
import { DocumentsService } from './documents.service';
import { CategoryDto, DocumentQueryDto, DownloadQueryDto, UpdateDocumentDto, UploadDocumentDto } from './dto/documents.dto';

const multipartFile = { type: 'string', format: 'binary' } as const;

@ApiTags('Documents')
@ApiCookieAuth('access-token')
@Controller('documents')
export class DocumentsController {
  constructor(
    private readonly documents: DocumentsService,
    private readonly config: AppConfigService,
  ) {}

  @Get()
  @RequirePermissions('documents.read')
  @ApiOperation({ summary: 'Search, filter, sort and paginate documents you can access' })
  list(@CurrentUser() user: AuthUser, @Query() query: DocumentQueryDto): Promise<Paginated<DocumentSummary>> {
    return this.documents.list(user, query);
  }

  @Post()
  @RequirePermissions('documents.create')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'title'],
      properties: {
        file: multipartFile,
        title: { type: 'string' },
        description: { type: 'string' },
        categoryId: { type: 'string', format: 'uuid' },
        visibility: { type: 'string', enum: ['PRIVATE', 'SHARED', 'WORKSPACE'] },
        tags: { type: 'array', items: { type: 'string' } },
        sharedWithIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
        reviewDate: { type: 'string', format: 'date' },
      },
    },
  })
  @ApiOperation({ summary: 'Upload a document', description: 'Max 25 MB. Extension and actual content are verified; macros are rejected.' })
  upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: UploadDocumentDto,
    @ReqContext() ctx: RequestContext,
  ): Promise<DocumentDetail> {
    return this.documents.upload(user, file, dto, ctx);
  }

  @Get(':id')
  @RequirePermissions('documents.read')
  @ApiOperation({ summary: 'Get document details' })
  get(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string): Promise<DocumentDetail> {
    return this.documents.get(user, id);
  }

  @Patch(':id')
  @RequirePermissions('documents.read')
  @ApiOperation({ summary: 'Edit document metadata and sharing (owner or documents.manage)' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: string,
    @Body() dto: UpdateDocumentDto,
    @ReqContext() ctx: RequestContext,
  ): Promise<DocumentDetail> {
    return this.documents.update(user, id, dto, ctx);
  }

  @Put(':id/file')
  @RequirePermissions('documents.create')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', required: ['file'], properties: { file: multipartFile } } })
  @ApiOperation({ summary: "Replace a document's file, keeping its metadata" })
  replaceFile(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @ReqContext() ctx: RequestContext,
  ): Promise<DocumentDetail> {
    return this.documents.replaceFile(user, id, file, ctx);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('documents.read')
  @ApiOperation({ summary: 'Delete a document (owner or documents.manage)' })
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @ReqContext() ctx: RequestContext): Promise<void> {
    return this.documents.remove(user, id, ctx);
  }

  @Get(':id/content')
  @RequirePermissions('documents.read')
  @ApiOperation({ summary: 'Stream document content', description: 'disposition=inline previews PDFs, images and text; everything else downloads.' })
  async content(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: string,
    @Query() query: DownloadQueryDto,
    @ReqContext() ctx: RequestContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const file = await this.documents.content(user, id, query.disposition, ctx);
    response.setHeader('Cache-Control', 'private, no-store');
    if (query.disposition === 'inline') {
      // Allow the frontend to embed previews, while preventing the file itself from running scripts.
      response.removeHeader('X-Frame-Options');
      response.setHeader(
        'Content-Security-Policy',
        `default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; frame-ancestors ${this.config.frontendUrl}`,
      );
    }
    return file;
  }

  @Get(':id/activity')
  @RequirePermissions('documents.read')
  @ApiOperation({ summary: "A document's activity history" })
  history(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: string,
    @Query() query: ActivityQueryDto,
  ): Promise<Paginated<ActivityEntry>> {
    return this.documents.history(user, id, query);
  }
}

@ApiTags('Categories')
@ApiCookieAuth('access-token')
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @RequirePermissions('documents.read')
  @ApiOperation({ summary: 'List document categories' })
  list(): Promise<Category[]> {
    return this.categories.list();
  }

  @Post()
  @RequirePermissions('categories.manage')
  @ApiOperation({ summary: 'Create a category' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CategoryDto, @ReqContext() ctx: RequestContext): Promise<Category> {
    return this.categories.create(user, dto, ctx);
  }

  @Put(':id')
  @RequirePermissions('categories.manage')
  @ApiOperation({ summary: 'Replace a category' })
  replace(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @Body() dto: CategoryDto, @ReqContext() ctx: RequestContext): Promise<Category> {
    return this.categories.replace(user, id, dto, ctx);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('categories.manage')
  @ApiOperation({ summary: 'Delete a category; its documents become uncategorised' })
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @ReqContext() ctx: RequestContext): Promise<void> {
    return this.categories.remove(user, id, ctx);
  }
}
