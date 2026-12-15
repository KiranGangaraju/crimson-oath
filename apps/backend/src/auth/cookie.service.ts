import { Injectable } from '@nestjs/common';
import type { CookieOptions, Response } from 'express';
import { COOKIE_NAMES } from '@vellum/shared';
import { AppConfigService } from '../config/app-config.service';

export const REFRESH_COOKIE_PATH = '/api/v1/auth';

@Injectable()
export class CookieService {
  constructor(private readonly config: AppConfigService) {}

  private base(sameSite: 'strict' | 'lax' = 'strict'): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.cookieSecure,
      sameSite,
      domain: this.config.cookieDomain,
      path: '/',
    };
  }

  setAuthCookies(response: Response, accessToken: string, refreshToken: string, refreshExpiresAt: Date): void {
    response.cookie(COOKIE_NAMES.access, accessToken, {
      ...this.base(),
      maxAge: this.config.accessTokenTtlSeconds * 1000,
    });
    response.cookie(COOKIE_NAMES.refresh, refreshToken, {
      ...this.base(),
      path: REFRESH_COOKIE_PATH,
      expires: refreshExpiresAt,
    });
    // Non-secret presence hint for the frontend router; Lax so it survives top-level navigation from email links.
    response.cookie(COOKIE_NAMES.session, '1', { ...this.base('lax'), expires: refreshExpiresAt });
  }

  setCsrfCookie(response: Response, token: string): void {
    response.cookie(COOKIE_NAMES.csrf, token, { ...this.base(), maxAge: 7 * 24 * 3600 * 1000 });
  }

  clearAuthCookies(response: Response): void {
    const base = this.base();
    response.clearCookie(COOKIE_NAMES.access, base);
    response.clearCookie(COOKIE_NAMES.refresh, { ...base, path: REFRESH_COOKIE_PATH });
    response.clearCookie(COOKIE_NAMES.session, this.base('lax'));
  }
}
