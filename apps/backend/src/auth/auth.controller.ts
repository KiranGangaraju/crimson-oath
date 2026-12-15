import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ACTIVITY_ACTIONS, COOKIE_NAMES, type CurrentUser as CurrentUserDto, type SessionInfo } from '@vellum/shared';
import type { AuthUser, RequestContext } from '../common/auth-user';
import { CurrentUser, Public, ReqContext } from '../common/decorators';
import { AppException } from '../common/app.exception';
import { ParseIdPipe } from '../common/pipes';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { AuthService } from './auth.service';
import { CookieService } from './cookie.service';
import { CsrfService } from './csrf.service';
import { SessionsService } from './sessions.service';
import { ChangePasswordDto, EmailDto, LoginDto, RegisterDto, ResetPasswordDto, TokenDto } from './dto/auth.dto';

const STRICT = { default: { limit: 10, ttl: 60_000 } };
const ACCEPTED = { message: 'If the details are valid, we have sent an email with next steps.' };

const cookies = (request: Request) => request.cookies as Record<string, string | undefined>;

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    private readonly cookies: CookieService,
    private readonly csrf: CsrfService,
    private readonly activity: ActivityLogsService,
  ) {}

  @Public()
  @Get('csrf')
  @ApiOperation({ summary: 'Get a CSRF token', description: 'Send it back in the X-CSRF-Token header on every non-GET request.' })
  issueCsrf(@Req() request: Request, @Res({ passthrough: true }) response: Response): { csrfToken: string } {
    const existing = cookies(request)[COOKIE_NAMES.csrf];
    const csrfToken = this.csrf.isValid(existing) ? existing : this.csrf.issue();
    this.cookies.setCsrfCookie(response, csrfToken);
    return { csrfToken };
  }

  @Public()
  @Throttle(STRICT)
  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Register an account', description: 'Responds identically whether or not the email is already registered.' })
  async register(@Body() dto: RegisterDto, @ReqContext() ctx: RequestContext): Promise<typeof ACCEPTED> {
    await this.auth.register(dto, ctx);
    return ACCEPTED;
  }

  @Public()
  @Throttle(STRICT)
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm an email address with the emailed token' })
  async verifyEmail(@Body() dto: TokenDto, @ReqContext() ctx: RequestContext): Promise<{ message: string }> {
    await this.auth.verifyEmail(dto.token, ctx);
    return { message: 'Email verified. You can now sign in.' };
  }

  @Public()
  @Throttle(STRICT)
  @Post('resend-verification')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Resend the verification email' })
  async resendVerification(@Body() dto: EmailDto): Promise<typeof ACCEPTED> {
    await this.auth.resendVerification(dto.email);
    return ACCEPTED;
  }

  @Public()
  @Throttle(STRICT)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in', description: 'Sets HttpOnly access and refresh cookies. Locks the account for 15 minutes after 5 failures.' })
  async login(
    @Body() dto: LoginDto,
    @ReqContext() ctx: RequestContext,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<CurrentUserDto> {
    const { tokens, user } = await this.auth.login(dto, ctx, cookies(request)[COOKIE_NAMES.refresh]);
    this.cookies.setAuthCookies(response, tokens.accessToken, tokens.refreshToken, tokens.refreshExpiresAt);
    return user;
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate the refresh token and issue a new access token' })
  async refresh(
    @ReqContext() ctx: RequestContext,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ refreshed: true }> {
    try {
      const tokens = await this.sessions.rotate(cookies(request)[COOKIE_NAMES.refresh], ctx);
      this.cookies.setAuthCookies(response, tokens.accessToken, tokens.refreshToken, tokens.refreshExpiresAt);
      return { refreshed: true };
    } catch (error) {
      if (error instanceof AppException && error.getStatus() === 401) this.cookies.clearAuthCookies(response);
      throw error;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Sign out and revoke the current session' })
  async logout(
    @ReqContext() ctx: RequestContext,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(cookies(request)[COOKIE_NAMES.refresh], ctx);
    this.cookies.clearAuthCookies(response);
  }

  @Public()
  @Throttle(STRICT)
  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Request a password reset email' })
  async forgotPassword(@Body() dto: EmailDto, @ReqContext() ctx: RequestContext): Promise<typeof ACCEPTED> {
    await this.auth.forgotPassword(dto.email, ctx);
    return ACCEPTED;
  }

  @Public()
  @Throttle(STRICT)
  @Post('reset-password/inspect')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check a reset or invitation token before showing the form' })
  inspectResetToken(@Body() dto: TokenDto) {
    return this.auth.inspectResetToken(dto.token);
  }

  @Public()
  @Throttle(STRICT)
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set a new password using a reset or invitation token', description: 'Revokes every existing session.' })
  async resetPassword(@Body() dto: ResetPasswordDto, @ReqContext() ctx: RequestContext): Promise<{ message: string }> {
    await this.auth.resetPassword(dto, ctx);
    return { message: 'Your password has been set. You can now sign in.' };
  }

  @Get('me')
  @ApiCookieAuth('access-token')
  @ApiOperation({ summary: 'Get the signed-in user with effective permissions' })
  me(@CurrentUser() user: AuthUser): Promise<CurrentUserDto> {
    return this.auth.currentUser(user.id);
  }

  @Throttle(STRICT)
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('access-token')
  @ApiOperation({ summary: 'Change password', description: 'Signs out every other session.' })
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @ReqContext() ctx: RequestContext,
  ): Promise<{ message: string }> {
    await this.auth.changePassword(user, dto, ctx);
    return { message: 'Password updated. Other sessions were signed out.' };
  }

  @Get('sessions')
  @ApiCookieAuth('access-token')
  @ApiOperation({ summary: 'List active sessions for the signed-in user' })
  listSessions(@CurrentUser() user: AuthUser): Promise<SessionInfo[]> {
    return this.sessions.list(user.id, user.sessionId);
  }

  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth('access-token')
  @ApiOperation({ summary: 'Revoke one of your sessions' })
  async revokeSession(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIdPipe) id: string,
    @ReqContext() ctx: RequestContext,
  ): Promise<void> {
    if (!(await this.sessions.revoke(user.id, id))) throw AppException.notFound('Session');
    await this.activity.record({ action: ACTIVITY_ACTIONS.AUTH_SESSION_REVOKED, actorId: user.id, entityType: 'session', entityId: id, ipAddress: ctx.ipAddress });
  }

  @Post('sessions/revoke-others')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('access-token')
  @ApiOperation({ summary: 'Sign out every other session' })
  async revokeOtherSessions(@CurrentUser() user: AuthUser, @ReqContext() ctx: RequestContext): Promise<{ revoked: number }> {
    const revoked = await this.sessions.revokeAll(user.id, user.sessionId);
    if (revoked > 0) {
      await this.activity.record({ action: ACTIVITY_ACTIONS.AUTH_SESSION_REVOKED, actorId: user.id, metadata: { count: revoked }, ipAddress: ctx.ipAddress });
    }
    return { revoked };
  }
}
