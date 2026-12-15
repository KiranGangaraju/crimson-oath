import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createTransport, type Transporter } from 'nodemailer';
import { AppConfigService } from '../config/app-config.service';
import type { MailContent } from './mail.templates';

/**
 * Sends transactional email. In development/test the "outbox" transport writes JSON files to
 * STORAGE_DIR/outbox instead of logging, so links with secrets never reach log output.
 */
@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);
  private transporter?: Transporter;
  private readonly outboxDir: string;

  constructor(private readonly config: AppConfigService) {
    this.outboxDir = join(config.storageDir, 'outbox');
  }

  async onModuleInit(): Promise<void> {
    const { mail } = this.config;
    if (mail.transport === 'smtp') {
      this.transporter = createTransport({
        host: mail.host,
        port: mail.port,
        secure: mail.port === 465,
        requireTLS: mail.port !== 465,
        auth: mail.user ? { user: mail.user, pass: mail.password } : undefined,
      });
    } else {
      await mkdir(this.outboxDir, { recursive: true });
    }
  }

  /** Delivery failures are logged (without content) and never surface to the caller. */
  async send(to: string, content: MailContent): Promise<void> {
    try {
      if (this.transporter) {
        await this.transporter.sendMail({ from: this.config.mail.from, to, ...content });
        return;
      }
      const file = join(this.outboxDir, `${Date.now()}-${randomUUID()}.json`);
      await writeFile(file, JSON.stringify({ to, from: this.config.mail.from, ...content, sentAt: new Date().toISOString() }, null, 2), { mode: 0o600 });
    } catch (error) {
      this.logger.error({ message: 'Email delivery failed', subject: content.subject }, (error as Error).stack);
    }
  }
}
