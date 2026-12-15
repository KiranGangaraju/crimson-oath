import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { unlink } from 'node:fs/promises';
import { ERROR_CODES, type ApiErrorBody, type ErrorCode } from '@vellum/shared';
import { Prisma } from '../../generated/prisma/client';
import { AppException } from '../app.exception';

const STATUS_CODES: Partial<Record<number, ErrorCode>> = {
  400: ERROR_CODES.VALIDATION_FAILED,
  401: ERROR_CODES.UNAUTHENTICATED,
  403: ERROR_CODES.FORBIDDEN,
  404: ERROR_CODES.NOT_FOUND,
  409: ERROR_CODES.CONFLICT,
  413: ERROR_CODES.PAYLOAD_TOO_LARGE,
  422: ERROR_CODES.BUSINESS_RULE,
  429: ERROR_CODES.RATE_LIMITED,
};

type ReqWithFile = Request & { file?: Express.Multer.File; requestId?: string };

/** Single place that turns every failure into the public error envelope without leaking internals. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<ReqWithFile>();
    const response = ctx.getResponse<Response>();

    if (request.file?.path) {
      unlink(request.file.path).catch(() => undefined);
    }

    const body = this.toBody(exception, request);
    if (body.error.statusCode >= 500) {
      this.logger.error(
        {
          message: 'Unhandled error',
          requestId: request.requestId,
          method: request.method,
          path: request.route ? String((request.route as { path: string }).path) : request.path,
        },
        exception instanceof Error ? exception.stack : String(exception),
      );
    }
    if (response.headersSent) return;
    response.status(body.error.statusCode).json(body);
  }

  private toBody(exception: unknown, request: ReqWithFile): ApiErrorBody {
    const requestId = request.requestId;

    if (exception instanceof AppException) {
      return {
        error: {
          statusCode: exception.getStatus(),
          code: exception.code,
          message: exception.message,
          details: exception.details,
          requestId,
        },
      };
    }

    if (exception instanceof ThrottlerException) {
      return {
        error: {
          statusCode: 429,
          code: ERROR_CODES.RATE_LIMITED,
          message: 'Too many requests. Please slow down and try again shortly.',
          requestId,
        },
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        return { error: { statusCode: 409, code: ERROR_CODES.CONFLICT, message: 'This record already exists', requestId } };
      }
      if (exception.code === 'P2025') {
        return { error: { statusCode: 404, code: ERROR_CODES.NOT_FOUND, message: 'Resource not found', requestId } };
      }
      if (exception.code === 'P2003') {
        return { error: { statusCode: 409, code: ERROR_CODES.CONFLICT, message: 'A related record is missing or in use', requestId } };
      }
    }

    // body-parser errors (oversized or malformed bodies) are plain errors carrying an HTTP status.
    const parserError = exception as { type?: string; status?: number };
    if (parserError?.type === 'entity.too.large') {
      return { error: { statusCode: 413, code: ERROR_CODES.PAYLOAD_TOO_LARGE, message: 'The request body is larger than allowed', requestId } };
    }
    if (parserError?.type === 'entity.parse.failed' || parserError?.type === 'encoding.unsupported') {
      return { error: { statusCode: 400, code: ERROR_CODES.VALIDATION_FAILED, message: 'The request body is not valid JSON', requestId } };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code = STATUS_CODES[status] ?? (status >= 500 ? ERROR_CODES.INTERNAL : ERROR_CODES.BUSINESS_RULE);
      const message =
        status === 413
          ? 'The upload is larger than allowed'
          : status >= 500
            ? 'Something went wrong on our side'
            : exception.message;
      return { error: { statusCode: status, code, message, requestId } };
    }

    return {
      error: {
        statusCode: 500,
        code: ERROR_CODES.INTERNAL,
        message: 'Something went wrong on our side. Please try again.',
        requestId,
      },
    };
  }
}
