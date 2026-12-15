import { VersioningType } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { CSRF_HEADER, ENCRYPTION } from '@vellum/shared';
import { AppConfigService } from './config/app-config.service';
import { createValidationPipe } from './common/pipes';
import { PayloadCryptoService } from './security/payload-crypto.service';
import { payloadEncryptionMiddleware } from './security/payload-encryption.middleware';

/** Applies HTTP-level configuration shared by the server and integration tests. */
export function configureApp(app: NestExpressApplication): AppConfigService {
  const config = app.get(AppConfigService);

  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');
  app.useBodyParser('json', { limit: '100kb' });
  app.useBodyParser('urlencoded', { limit: '100kb', extended: false });
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      strictTransportSecurity: config.isProduction ? { maxAge: 31_536_000, includeSubDomains: true } : false,
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );
  app.use(cookieParser());
  // Encrypted payloads vary per message, so validators would never match; caching is disabled for them anyway.
  app.set('etag', false);
  app.enableCors({
    origin: [config.frontendUrl],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', CSRF_HEADER, 'X-Request-Id', ENCRYPTION.keyHeader],
    exposedHeaders: ['X-Request-Id', 'Content-Disposition', 'X-Export-Rows', 'X-Export-Truncated', ENCRYPTION.flagHeader],
    maxAge: 600,
  });
  if (config.payloadEncryption) app.use(payloadEncryptionMiddleware(app.get(PayloadCryptoService)));
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(createValidationPipe());
  app.enableShutdownHooks();

  if (config.swaggerEnabled) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Crimson Oath API')
        .setDescription(
          'Secure document workspace API. Authentication uses HttpOnly cookies; every non-GET request needs the ' +
            '`X-CSRF-Token` header obtained from `GET /api/v1/auth/csrf`. Responses use `{ data }` or `{ data, meta }`; ' +
            'errors use `{ error: { statusCode, code, message, details?, requestId } }`.',
        )
        .setVersion('1.0')
        .addCookieAuth('vellum_at', { type: 'apiKey', in: 'cookie' }, 'access-token')
        .addApiKey({ type: 'apiKey', in: 'header', name: CSRF_HEADER }, 'csrf')
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document, {
      jsonDocumentUrl: 'api/docs/openapi.json',
      swaggerOptions: { withCredentials: true },
    });
  }
  return config;
}
