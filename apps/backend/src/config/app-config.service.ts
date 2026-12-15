import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolve } from 'node:path';
import type { EnvironmentVariables } from './env.validation';

/** Typed, read-once view over validated environment configuration. */
@Injectable()
export class AppConfigService {
  readonly nodeEnv: EnvironmentVariables['NODE_ENV'];
  readonly isProduction: boolean;
  readonly isTest: boolean;
  readonly port: number;
  readonly frontendUrl: string;
  readonly trustProxy: number;
  readonly logLevel: EnvironmentVariables['LOG_LEVEL'];
  readonly databaseUrl: string;
  readonly databasePoolMax: number;
  readonly jwtAccessSecret: string;
  readonly accessTokenTtlSeconds: number;
  readonly refreshTokenTtlDays: number;
  readonly cookieDomain: string | undefined;
  readonly cookieSecure: boolean;
  readonly storageDir: string;
  readonly mail: {
    transport: 'outbox' | 'smtp';
    from: string;
    host?: string;
    port: number;
    user?: string;
    password?: string;
  };
  readonly clamav: { host?: string; port: number };
  readonly swaggerEnabled: boolean;
  readonly rateLimitDisabled: boolean;
  readonly payloadEncryption: boolean;
  readonly apiLogsEnabled: boolean;

  constructor(config: ConfigService) {
    // Values were validated and defaulted by validateEnv at startup.
    const get = <K extends keyof EnvironmentVariables>(key: K) => config.get<EnvironmentVariables[K]>(key) as EnvironmentVariables[K];
    this.nodeEnv = get('NODE_ENV');
    this.isProduction = this.nodeEnv === 'production';
    this.isTest = this.nodeEnv === 'test';
    this.port = get('PORT');
    this.frontendUrl = get('FRONTEND_URL').replace(/\/$/, '');
    this.trustProxy = get('TRUST_PROXY');
    this.logLevel = get('LOG_LEVEL');
    this.databaseUrl = get('DATABASE_URL');
    this.databasePoolMax = get('DATABASE_POOL_MAX');
    this.jwtAccessSecret = get('JWT_ACCESS_SECRET');
    this.accessTokenTtlSeconds = get('ACCESS_TOKEN_TTL_SECONDS');
    this.refreshTokenTtlDays = get('REFRESH_TOKEN_TTL_DAYS');
    this.cookieDomain = get('COOKIE_DOMAIN') || undefined;
    this.cookieSecure = get('COOKIE_SECURE');
    this.storageDir = resolve(get('STORAGE_DIR'));
    this.mail = {
      transport: get('MAIL_TRANSPORT'),
      from: get('MAIL_FROM'),
      host: get('SMTP_HOST'),
      port: get('SMTP_PORT'),
      user: get('SMTP_USER'),
      password: get('SMTP_PASSWORD'),
    };
    this.clamav = { host: get('CLAMAV_HOST'), port: get('CLAMAV_PORT') };
    this.swaggerEnabled = get('SWAGGER_ENABLED');
    this.rateLimitDisabled = get('RATE_LIMIT_DISABLED');
    this.payloadEncryption = get('PAYLOAD_ENCRYPTION');
    this.apiLogsEnabled = get('API_LOGS_ENABLED');
  }
}
