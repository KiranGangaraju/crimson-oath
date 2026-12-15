import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { RoleDetail } from '@vellum/shared';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { CurrentUser, ReqContext, RequirePermissions } from '../common/decorators';
import { ParseIdPipe } from '../common/pipes';
import { RolesService } from './roles.service';
import { CreateRoleDto, ReplaceRolePermissionsDto, UpdateRoleDto } from './dto/roles.dto';

@ApiTags('Roles')
@ApiCookieAuth('access-token')
@Controller('roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  @RequirePermissions('roles.read')
  @ApiOperation({ summary: 'List roles with their permissions and member counts' })
  list(): Promise<RoleDetail[]> {
    return this.roles.list();
  }

  @Get(':id')
  @RequirePermissions('roles.read')
  @ApiOperation({ summary: 'Get a role' })
  get(@Param('id', ParseIdPipe) id: string): Promise<RoleDetail> {
    return this.roles.get(id);
  }

  @Post()
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Create a custom role' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateRoleDto, @ReqContext() ctx: RequestContext): Promise<RoleDetail> {
    return this.roles.create(user, dto, ctx);
  }

  @Patch(':id')
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Rename or describe a role' })
  update(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @Body() dto: UpdateRoleDto, @ReqContext() ctx: RequestContext): Promise<RoleDetail> {
    return this.roles.update(user, id, dto, ctx);
  }

  @Put(':id/permissions')
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: "Replace a role's full permission set" })
  replacePermissions(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: string,
    @Body() dto: ReplaceRolePermissionsDto,
    @ReqContext() ctx: RequestContext,
  ): Promise<RoleDetail> {
    return this.roles.replacePermissions(user, id, dto.permissions, ctx);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Delete an unused custom role' })
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIdPipe) id: string, @ReqContext() ctx: RequestContext): Promise<void> {
    return this.roles.remove(user, id, ctx);
  }
}
