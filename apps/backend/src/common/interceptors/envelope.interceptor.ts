import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import { isPaginated } from '../utils/pagination';

/** Wraps handler results in the `{ data }` / `{ data, meta }` envelope. */
@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(_: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((value: unknown) => {
        if (value === undefined || value instanceof StreamableFile) return value;
        if (isPaginated(value)) return { data: value.items, meta: value.meta };
        return { data: value };
      }),
    );
  }
}
