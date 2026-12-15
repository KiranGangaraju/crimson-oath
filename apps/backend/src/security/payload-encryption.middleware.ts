import { HttpStatus } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { ENCRYPTION, ERROR_CODES, type ApiErrorBody } from '@vellum/shared';
import { isEncryptedPayload, payloadAad, PayloadCryptoService, PayloadKeyError } from './payload-crypto.service';

type EncRequest = Request & { requestId?: string; payloadKey?: Buffer };

function reject(response: Response, message: string): void {
  const body: ApiErrorBody = {
    error: { statusCode: HttpStatus.BAD_REQUEST, code: ERROR_CODES.ENCRYPTION_KEY_INVALID, message },
  };
  response.status(HttpStatus.BAD_REQUEST).json(body);
}

/**
 * Opens encrypted requests and seals JSON responses for clients that present a key token.
 * Requests without the header pass through untouched (Swagger, curl, integration tests).
 * Must run after the JSON body parser and before routing.
 */
export function payloadEncryptionMiddleware(crypto: PayloadCryptoService) {
  return (request: EncRequest, response: Response, next: NextFunction): void => {
    const token = request.header(ENCRYPTION.keyHeader);
    if (!token) return next();

    let key: Buffer;
    try {
      key = crypto.unwrap(token);
    } catch (error) {
      return reject(response, error instanceof PayloadKeyError ? 'Secure channel expired. Retrying…' : 'Secure channel error');
    }

    const pathname = request.path;
    const method = request.method;

    // Responses are sealed even if the request itself fails to open, so the error stays private too.
    const json = response.json.bind(response);
    response.json = (body: unknown) => {
      response.setHeader(ENCRYPTION.flagHeader, String(ENCRYPTION.version));
      response.setHeader('Cache-Control', 'no-store');
      return json(crypto.encrypt(key, body, payloadAad(method, pathname, 'response')));
    };
    response.vary(ENCRYPTION.keyHeader);
    request.payloadKey = key;

    try {
      const encodedQuery = request.query[ENCRYPTION.queryParam];
      if (encodedQuery !== undefined) {
        if (typeof encodedQuery !== 'string' || Object.keys(request.query).length !== 1) {
          throw new PayloadKeyError('Encrypted queries must not be mixed with plain parameters');
        }
        const [iv, ct] = encodedQuery.split('.');
        const query = crypto.decrypt(key, { v: ENCRYPTION.version, iv: iv ?? '', ct: ct ?? '' }, payloadAad(method, pathname, 'query'));
        if (typeof query !== 'object' || query === null || Array.isArray(query)) throw new PayloadKeyError('Query must be an object');
        const plain: Record<string, string> = {};
        for (const [k, v] of Object.entries(query as Record<string, unknown>)) {
          if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') plain[k] = String(v);
        }
        Object.defineProperty(request, 'query', { value: plain, writable: true, configurable: true, enumerable: true });
      }

      const isJson = request.is('application/json') === 'application/json';
      if (isJson && request.body !== undefined && Object.keys(request.body as object).length > 0) {
        if (!isEncryptedPayload(request.body)) throw new PayloadKeyError('JSON bodies must be encrypted when a key is presented');
        request.body = crypto.decrypt(key, request.body, payloadAad(method, pathname, 'request'));
      }
    } catch (error) {
      if (error instanceof PayloadKeyError) return reject(response, 'The request could not be decrypted');
      return next(error);
    }
    next();
  };
}
