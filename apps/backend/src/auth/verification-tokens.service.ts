import { Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@vellum/shared';
import { HttpStatus } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { TokenPurpose, type Prisma } from '../generated/prisma/client';
import { AppException } from '../common/app.exception';
import { randomToken, sha256 } from '../common/utils/crypto';

export const TOKEN_TTL_MS: Record<TokenPurpose, number> = {
  EMAIL_VERIFICATION: 24 * 3600 * 1000,
  PASSWORD_RESET: 30 * 60 * 1000,
  INVITATION: 72 * 3600 * 1000,
};

type Db = Pick<PrismaService, 'verificationToken'> | Prisma.TransactionClient;

/** Single-use secrets delivered by email. Only SHA-256 hashes are stored. */
@Injectable()
export class VerificationTokensService {
  constructor(private readonly prisma: PrismaService) {}

  /** Issues a new token and invalidates outstanding tokens of the same purpose. */
  async issue(userId: string, purpose: TokenPurpose, db: Db = this.prisma): Promise<string> {
    const token = randomToken(32);
    await db.verificationToken.updateMany({
      where: { userId, purpose, usedAt: null },
      data: { usedAt: new Date() },
    });
    await db.verificationToken.create({
      data: { userId, purpose, tokenHash: sha256(token), expiresAt: new Date(Date.now() + TOKEN_TTL_MS[purpose]) },
    });
    return token;
  }

  async peek(token: string, purposes: TokenPurpose[]) {
    if (!token || token.length > 128) return null;
    const record = await this.prisma.verificationToken.findUnique({
      where: { tokenHash: sha256(token) },
      select: { id: true, userId: true, purpose: true, expiresAt: true, usedAt: true, user: { select: { email: true, firstName: true } } },
    });
    if (!record || record.usedAt || record.expiresAt <= new Date() || !purposes.includes(record.purpose)) return null;
    return record;
  }

  /** Atomically marks the token used; throws if it was already consumed or is invalid. */
  async consume(token: string, purposes: TokenPurpose[], db: Prisma.TransactionClient) {
    const record = await this.peek(token, purposes);
    if (!record) throw this.invalid();
    const result = await db.verificationToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (result.count === 0) throw this.invalid();
    return record;
  }

  invalid(): AppException {
    return new AppException(HttpStatus.BAD_REQUEST, ERROR_CODES.INVALID_TOKEN, 'This link is invalid or has expired. Request a new one.');
  }
}

export { TokenPurpose };
