import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Put,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CurrentUser as CurrentUserDto } from '@vellum/shared';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { CurrentUser, ReqContext } from '../common/decorators';
import { ParseIdPipe } from '../common/pipes';
import { ProfilesService } from './profiles.service';
import { UpdateProfileDto } from './dto/profile.dto';

@ApiTags('Profile')
@ApiCookieAuth('access-token')
@Controller('profile')
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService) {}

  @Get()
  @ApiOperation({ summary: 'Get your profile' })
  get(@CurrentUser() user: AuthUser): Promise<CurrentUserDto> {
    return this.profiles.get(user);
  }

  @Patch()
  @ApiOperation({ summary: 'Update your personal information' })
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto, @ReqContext() ctx: RequestContext): Promise<CurrentUserDto> {
    return this.profiles.update(user, dto, ctx);
  }

  @Put('avatar')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } }, required: ['file'] } })
  @ApiOperation({ summary: 'Upload or replace your profile photo', description: 'PNG, JPEG or WebP up to 2 MB. Content is verified server-side.' })
  replaceAvatar(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @ReqContext() ctx: RequestContext,
  ): Promise<CurrentUserDto> {
    return this.profiles.replaceAvatar(user, file, ctx);
  }

  @Delete('avatar')
  @ApiOperation({ summary: 'Remove your profile photo' })
  removeAvatar(@CurrentUser() user: AuthUser, @ReqContext() ctx: RequestContext): Promise<CurrentUserDto> {
    return this.profiles.removeAvatar(user, ctx);
  }
}

@ApiTags('Profile')
@ApiCookieAuth('access-token')
@Controller('users')
export class AvatarsController {
  constructor(private readonly profiles: ProfilesService) {}

  @Get(':id/avatar')
  @Header('Cache-Control', 'private, max-age=86400, immutable')
  @ApiOperation({ summary: "Stream a user's profile photo (authenticated)" })
  avatar(@Param('id', ParseIdPipe) id: string): Promise<StreamableFile> {
    return this.profiles.avatar(id);
  }
}
