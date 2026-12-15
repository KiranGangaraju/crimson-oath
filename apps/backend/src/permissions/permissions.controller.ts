import { Controller, Get } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSION_DEFINITIONS, type PermissionDefinition } from '@vellum/shared';
import { RequirePermissions } from '../common/decorators';

@ApiTags('Permissions')
@ApiCookieAuth('access-token')
@Controller('permissions')
export class PermissionsController {
  @Get()
  @RequirePermissions('roles.read')
  @ApiOperation({ summary: 'List every permission that can be granted to a role' })
  list(): readonly PermissionDefinition[] {
    return PERMISSION_DEFINITIONS;
  }
}
