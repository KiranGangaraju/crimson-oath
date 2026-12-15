import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

const toBool = ({ value }: { value: unknown }) =>
  value === true || value === 'true' || value === '1';

export class EnvironmentVariables {
  @IsIn(['development', 'production', 'test'])
  NODE_ENV: 'development' | 'production' | 'test' = 'development';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT = 3001;

  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  FRONTEND_URL!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  TRUST_PROXY = 0;

  @IsIn(['error', 'warn', 'log', 'debug', 'verbose'])
  LOG_LEVEL: 'error' | 'warn' | 'log' | 'debug' | 'verbose' = 'log';

  @IsString()
  @MinLength(10)
  DATABASE_URL!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  DATABASE_POOL_MAX = 10;

  @IsString()
  @MinLength(32, { message: 'JWT_ACCESS_SECRET must be at least 32 characters' })
  JWT_ACCESS_SECRET!: string;

  @Type(() => Number)
  @IsInt()
  @Min(60)
  @Max(3600)
  ACCESS_TOKEN_TTL_SECONDS = 900;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  REFRESH_TOKEN_TTL_DAYS = 14;

  @IsOptional()
  @IsString()
  COOKIE_DOMAIN?: string;

  @Transform(toBool)
  @IsBoolean()
  COOKIE_SECURE = false;

  @IsString()
  STORAGE_DIR = './storage';

  @IsIn(['outbox', 'smtp'])
  MAIL_TRANSPORT: 'outbox' | 'smtp' = 'outbox';

  @IsString()
  MAIL_FROM = 'Crimson Oath <no-reply@crimson-oath.local>';

  @IsOptional()
  @IsString()
  SMTP_HOST?: string;

  @Type(() => Number)
  @IsInt()
  SMTP_PORT = 587;

  @IsOptional()
  @IsString()
  SMTP_USER?: string;

  @IsOptional()
  @IsString()
  SMTP_PASSWORD?: string;

  @IsOptional()
  @IsString()
  CLAMAV_HOST?: string;

  @Type(() => Number)
  @IsInt()
  CLAMAV_PORT = 3310;

  @Transform(toBool)
  @IsBoolean()
  SWAGGER_ENABLED = true;

  @Transform(toBool)
  @IsBoolean()
  RATE_LIMIT_DISABLED = false;

  /** Application-layer payload encryption on top of TLS (see docs/security.md). */
  @Transform(toBool)
  @IsBoolean()
  PAYLOAD_ENCRYPTION = true;

  /** Record one metadata-only row per API request for the API logs module (no bodies, no query values). */
  @Transform(toBool)
  @IsBoolean()
  API_LOGS_ENABLED = true;
}

export function validateEnv(config: Record<string, unknown>): EnvironmentVariables {
  const normalized = Object.fromEntries(
    Object.entries(config).map(([k, v]) => [k, v === '' ? undefined : v]),
  );
  const env = plainToInstance(EnvironmentVariables, normalized, { exposeDefaultValues: true });
  const errors = validateSync(env, { skipMissingProperties: false, whitelist: false });
  if (errors.length > 0) {
    const messages = errors.flatMap((e) => Object.values(e.constraints ?? {}));
    throw new Error(`Invalid environment configuration:\n  - ${messages.join('\n  - ')}`);
  }
  if (env.NODE_ENV === 'production') {
    // API docs are opt-in in production.
    if (normalized.SWAGGER_ENABLED === undefined) env.SWAGGER_ENABLED = false;
    const problems: string[] = [];
    if (!env.COOKIE_SECURE) problems.push('COOKIE_SECURE must be true in production');
    if (env.MAIL_TRANSPORT !== 'smtp') problems.push('MAIL_TRANSPORT must be smtp in production');
    if (env.RATE_LIMIT_DISABLED) problems.push('RATE_LIMIT_DISABLED is not allowed in production');
    if (problems.length) throw new Error(`Invalid production configuration:\n  - ${problems.join('\n  - ')}`);
  }
  if (env.RATE_LIMIT_DISABLED && env.NODE_ENV !== 'test') {
    throw new Error('RATE_LIMIT_DISABLED may only be set when NODE_ENV=test');
  }
  if (env.MAIL_TRANSPORT === 'smtp' && !env.SMTP_HOST) {
    throw new Error('SMTP_HOST is required when MAIL_TRANSPORT=smtp');
  }
  return env;
}
