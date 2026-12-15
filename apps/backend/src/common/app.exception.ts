import { HttpException, HttpStatus } from '@nestjs/common';
import { ERROR_CODES, type ErrorCode, type FieldError } from '@vellum/shared';

/** Domain error carrying a stable machine-readable code and optional field-level details. */
export class AppException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: ErrorCode,
    message: string,
    readonly details?: FieldError[],
  ) {
    super(message, status);
  }

  static notFound(resource = 'Resource'): AppException {
    return new AppException(HttpStatus.NOT_FOUND, ERROR_CODES.NOT_FOUND, `${resource} not found`);
  }

  static forbidden(message = 'You do not have permission to perform this action'): AppException {
    return new AppException(HttpStatus.FORBIDDEN, ERROR_CODES.FORBIDDEN, message);
  }

  static unauthenticated(message = 'Authentication required', code: ErrorCode = ERROR_CODES.UNAUTHENTICATED): AppException {
    return new AppException(HttpStatus.UNAUTHORIZED, code, message);
  }

  static conflict(message: string, field?: string): AppException {
    return new AppException(
      HttpStatus.CONFLICT,
      ERROR_CODES.CONFLICT,
      message,
      field ? [{ field, message }] : undefined,
    );
  }

  static businessRule(message: string, field?: string): AppException {
    return new AppException(
      HttpStatus.UNPROCESSABLE_ENTITY,
      ERROR_CODES.BUSINESS_RULE,
      message,
      field ? [{ field, message }] : undefined,
    );
  }

  static validation(details: FieldError[], message = 'Some fields need attention'): AppException {
    return new AppException(HttpStatus.BAD_REQUEST, ERROR_CODES.VALIDATION_FAILED, message, details);
  }

  static fileRejected(message: string): AppException {
    return new AppException(HttpStatus.UNPROCESSABLE_ENTITY, ERROR_CODES.FILE_REJECTED, message, [
      { field: 'file', message },
    ]);
  }
}
