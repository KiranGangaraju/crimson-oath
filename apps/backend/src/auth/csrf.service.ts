import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { hmac, randomToken, safeEqual } from '../common/utils/crypto';

/** Signed double-submit CSRF tokens: `<random>.<hmac(random)>`. */
@Injectable()
export class CsrfService {
  private readonly secret: string;

  constructor(config: AppConfigService) {
    this.secret = hmac(config.jwtAccessSecret, 'vellum-csrf-v1');
  }

  issue(): string {
    const value = randomToken(24);
    return `${value}.${hmac(this.secret, value)}`;
  }

  isValid(token: string | undefined): token is string {
    if (!token || token.length > 128) return false;
    const [value, signature] = token.split('.');
    return Boolean(value && signature) && safeEqual(hmac(this.secret, value), signature);
  }

  matches(cookie: string | undefined, header: string | undefined): boolean {
    return this.isValid(cookie) && this.isValid(header) && safeEqual(cookie, header);
  }
}
