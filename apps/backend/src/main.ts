import { ConsoleLogger, type LogLevel } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

const LEVELS: LogLevel[] = ['fatal', 'error', 'warn', 'log', 'debug', 'verbose'];

async function bootstrap(): Promise<void> {
  const isProduction = process.env.NODE_ENV === 'production';
  const threshold = LEVELS.indexOf((process.env.LOG_LEVEL as LogLevel | undefined) ?? 'log');
  const logger = new ConsoleLogger({
    json: isProduction,
    colors: !isProduction,
    logLevels: LEVELS.slice(0, threshold < 0 ? 4 : threshold + 1),
  });

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger, bodyParser: false });
  const config = configureApp(app);

  try {
    await app.listen(config.port);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EADDRINUSE') {
      logger.fatal(`Port ${config.port} is already in use. Stop the other process; Crimson Oath will not switch ports.`, 'Bootstrap');
      process.exit(1);
    }
    throw error;
  }
  logger.log(`API listening on http://localhost:${config.port}/api/v1 (docs: /api/docs)`, 'Bootstrap');
}

void bootstrap();
