import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { UserDetail, UserRef, UserSummary } from '@vellum/shared';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { CurrentUser, ReqContext, RequirePermissions } from '../common/decorators';
import { ParseIdPipe } from '../common/pipes';
import type { Paginated } from '../common/utils/pagination';
import { UsersService } from './users.service';
import { CreateUserDto, DirectoryQueryDto, UpdateUserDto, UserQueryDto } from './dto/users.dto';

@ApiTags('Users')
@ApiCookieAuth('access-token')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermissions('users.read')
  @ApiOperation({ summary: 'Search, filter, sort and paginate users' })
  list(@Query() query: UserQueryDto): Promise<Paginated<UserSummary>> {
    return this.users.list(query);
  }

  @Get('directory')
  @RequirePermissions('documents.create')
  @ApiOperation({ summary: 'Look up active people to share documents with (minimal fields)' })
  directory(@CurrentUser() user: AuthUser, @Query() query: DirectoryQueryDto): Promise<UserRef[]> {
    return this.users.directory(user, query);
  }

  @Get(':id')
  @RequirePermissions('users.read')
  @ApiOperation({ summary: 'Get a user' })
  get(@Param('id', ParseIdPipe) id: string): Promise<UserDetail> {
    return this.users.get(id);
  }

  @Post()
  @RequirePermissions('users.create')
  @ApiOperation({ summary: 'Invite a user', description: 'Creates a pending account and emails a 72-hour invitation link.' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateUserDto, @ReqContext() ctx: RequestContext): Promise<UserSummary> {
    return this.users.create(user, dto, ctx);
  }

  @Post(':id/resend-invitation')
  @HttpCode(HttpStatus.ACCEPTED)
  @RequirePermissions('users.create')
  @ApiOperation({ summary: 'Resend a pending invitation' })
  async resendInvitation(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string): Promise<{ message: string }> {
    await this.users.resendInvitation(user, id);
    return { message: 'Invitation sent' };
  }

  @Patch(':id')
  @RequirePermissions('users.update')
  @ApiOperation({ summary: 'Partially update a user', description: 'Role changes are limited to roles whose permissions you hold.' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: string,
    @Body() dto: UpdateUserDto,
    @ReqContext() ctx: RequestContext,
  ): Promise<UserSummary> {
    return this.users.update(user, id, dto, ctx);
  }

  @Post(':id/activate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('users.update')
  @ApiOperation({ summary: 'Activate a user' })
  activate(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @ReqContext() ctx: RequestContext): Promise<UserSummary> {
    return this.users.setStatus(user, id, true, ctx);
  }

  @Post(':id/deactivate')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('users.update')
  @ApiOperation({ summary: 'Deactivate a user and revoke their sessions' })
  deactivate(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @ReqContext() ctx: RequestContext): Promise<UserSummary> {
    return this.users.setStatus(user, id, false, ctx);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('users.delete')
  @ApiOperation({ summary: 'Permanently delete a user and the documents they own' })
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @ReqContext() ctx: RequestContext): Promise<void> {
    return this.users.remove(user, id, ctx);
  }
}
