import { EventEmitter } from 'node:events';
import type { NextFunction, Request, Response } from 'express';
import type { AppConfigService } from '../config/app-config.service';
import type { PrismaService } from '../database/prisma.service';
import { ApiRequestLogMiddleware, buildLogEntry } from './api-request-log.middleware';
import { ApiRequestLogger, type ApiRequestLogInput } from './api-request-logger.service';

const entry = (overrides: Partial<ApiRequestLogInput> = {}): ApiRequestLogInput => ({
  requestId: 'req-1',
  method: 'GET',
  path: '/api/v1/documents',
  route: '/api/v1/documents',
  status: 200,
  durationMs: 4.2,
  encrypted: false,
  userId: null,
  ipAddress: '127.0.0.1',
  userAgent: 'jest',
  createdAt: new Date(),
  ...overrides,
});

function stubPrisma() {
  return {
    apiRequestLog: {
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 3 }),
    },
    user: { findMany: jest.fn().mockResolvedValue([]) },
    appSetting: { findUnique: jest.fn().mockResolvedValue(null) },
  };
}

describe('ApiRequestLogger', () => {
  let prisma: ReturnType<typeof stubPrisma>;
  let logger: ApiRequestLogger;

  beforeEach(() => {
    jest.useFakeTimers();
    prisma = stubPrisma();
    logger = new ApiRequestLogger(prisma as unknown as PrismaService);
    jest.spyOn(logger['logger'], 'error').mockImplementation(() => undefined);
  });
  afterEach(async () => {
    await logger.onModuleDestroy();
    jest.useRealTimers();
  });

  it('buffers entries and writes them together after 2 seconds', async () => {
    logger.enqueue(entry());
    logger.enqueue(entry({ requestId: 'req-2' }));
    expect(prisma.apiRequestLog.createMany).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1_999);
    expect(prisma.apiRequestLog.createMany).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    await Promise.resolve();
    expect(prisma.apiRequestLog.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.apiRequestLog.createMany.mock.calls[0][0].data).toHaveLength(2);
    expect(logger.pending).toBe(0);
  });

  it('flushes immediately at 200 entries', async () => {
    for (let i = 0; i < 200; i++) logger.enqueue(entry({ requestId: `r${i}` }));
    await Promise.resolve();
    expect(prisma.apiRequestLog.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.apiRequestLog.createMany.mock.calls[0][0].data).toHaveLength(200);
  });

  it('exposes flush() and does nothing when the buffer is empty', async () => {
    await logger.flush();
    expect(prisma.apiRequestLog.createMany).not.toHaveBeenCalled();
    logger.enqueue(entry());
    await logger.flush();
    expect(prisma.apiRequestLog.createMany).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(5_000);
    await Promise.resolve();
    expect(prisma.apiRequestLog.createMany).toHaveBeenCalledTimes(1);
  });

  it('flushes on module destroy', async () => {
    logger.enqueue(entry());
    await logger.onModuleDestroy();
    expect(prisma.apiRequestLog.createMany).toHaveBeenCalledTimes(1);
  });

  it('swallows and logs write failures', async () => {
    prisma.apiRequestLog.createMany.mockRejectedValue(new Error('db down'));
    logger.enqueue(entry());
    await expect(logger.flush()).resolves.toBeUndefined();
    expect(logger['logger'].error).toHaveBeenCalled();
    // A later batch still goes through once the database recovers.
    prisma.apiRequestLog.createMany.mockResolvedValue({ count: 1 });
    logger.enqueue(entry());
    await logger.flush();
    expect(prisma.apiRequestLog.createMany).toHaveBeenCalledTimes(2);
  });

  it('retries without links to users that no longer exist', async () => {
    prisma.apiRequestLog.createMany.mockRejectedValueOnce(new Error('foreign key'));
    prisma.user.findMany.mockResolvedValue([{ id: 'kept' }]);
    logger.enqueue(entry({ userId: 'kept' }));
    logger.enqueue(entry({ userId: 'gone' }));
    await logger.flush();
    expect(prisma.apiRequestLog.createMany).toHaveBeenCalledTimes(2);
    const retried = prisma.apiRequestLog.createMany.mock.calls[1][0].data as ApiRequestLogInput[];
    expect(retried.map((e) => e.userId)).toEqual(['kept', null]);
  });

  it('purges by the configured retention on an hourly, unref-ed interval', async () => {
    prisma.appSetting.findUnique.mockResolvedValue({ key: 'logs.retentionDays', value: 7 });
    const now = new Date('2026-05-20T12:00:00.000Z');
    await expect(logger.purgeExpired(now)).resolves.toBe(3);
    expect(prisma.apiRequestLog.deleteMany).toHaveBeenCalledWith({ where: { createdAt: { lt: new Date('2026-05-13T12:00:00.000Z') } } });

    logger.onModuleInit();
    prisma.apiRequestLog.deleteMany.mockClear();
    jest.advanceTimersByTime(ApiRequestLogger.PURGE_INTERVAL_MS);
    await Promise.resolve();
    expect(prisma.appSetting.findUnique).toHaveBeenCalledTimes(2);
  });
});

describe('ApiRequestLogMiddleware', () => {
  const config = (enabled = true) => ({ apiLogsEnabled: enabled }) as AppConfigService;

  function fakeExchange(method: string, url: string, headers: Record<string, string> = {}) {
    const response = Object.assign(new EventEmitter(), {
      statusCode: 201,
      getHeader: (name: string) => (name === 'X-Request-Id' ? 'hdr-id' : undefined),
    });
    const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
    const request = {
      method,
      url,
      originalUrl: url,
      baseUrl: '',
      ip: '::ffff:10.0.0.5',
      socket: {},
      headers: lower,
      header: (name: string) => lower[name.toLowerCase()],
      body: { password: 'secret' },
    };
    return { request: request as unknown as Request, response: response as unknown as Response & EventEmitter };
  }

  it('records metadata only on finish, without query values or bodies', () => {
    const requestLogger = { enqueue: jest.fn() } as unknown as ApiRequestLogger;
    const middleware = new ApiRequestLogMiddleware(requestLogger, config());
    const { request, response } = fakeExchange('POST', '/api/v1/documents/abc?token=secret', { 'user-agent': 'UA', 'x-enc-key': 'k' });
    const next = jest.fn() as NextFunction;
    middleware.use(request, response, next);
    expect(next).toHaveBeenCalled();
    expect(requestLogger.enqueue).not.toHaveBeenCalled();

    Object.assign(request, { user: { id: 'user-1' }, route: { path: '/api/v1/documents/:id' }, requestId: 'rid' });
    response.emit('finish');
    const logged = (requestLogger.enqueue as jest.Mock).mock.calls[0][0] as ApiRequestLogInput;
    expect(logged).toMatchObject({
      requestId: 'rid',
      method: 'POST',
      path: '/api/v1/documents/abc',
      route: '/api/v1/documents/:id',
      status: 201,
      encrypted: true,
      userId: 'user-1',
      ipAddress: '10.0.0.5',
      userAgent: 'UA',
    });
    expect(JSON.stringify(logged)).not.toContain('secret');
    expect(Object.keys(logged).sort()).toEqual(
      ['createdAt', 'durationMs', 'encrypted', 'ipAddress', 'method', 'path', 'requestId', 'route', 'status', 'userAgent', 'userId'].sort(),
    );
  });

  it('skips excluded requests and honours API_LOGS_ENABLED', () => {
    const requestLogger = { enqueue: jest.fn() } as unknown as ApiRequestLogger;
    for (const [mw, method, url] of [
      [new ApiRequestLogMiddleware(requestLogger, config()), 'GET', '/api/v1/logs/requests?page=2'],
      [new ApiRequestLogMiddleware(requestLogger, config()), 'OPTIONS', '/api/v1/documents'],
      [new ApiRequestLogMiddleware(requestLogger, config(false)), 'POST', '/api/v1/documents'],
    ] as const) {
      const { request, response } = fakeExchange(method, url);
      mw.use(request, response, jest.fn());
      response.emit('finish');
    }
    expect(requestLogger.enqueue).not.toHaveBeenCalled();
  });

  it('falls back to the response request id and a null route', () => {
    const { request, response } = fakeExchange('DELETE', '/api/v1/nope');
    const logged = buildLogEntry(request, response, '/api/v1/nope', 1.234, new Date());
    expect(logged).toMatchObject({ requestId: 'hdr-id', route: null, userId: null, encrypted: false, durationMs: 1.23 });
  });
});
