import { Injectable } from '@nestjs/common';
import { hash, needsRehash, verify } from 'argon2';
import { ARGON_OPTIONS } from './argon';

@Injectable()
export class PasswordService {
  private dummyHash?: Promise<string>;

  hash(password: string): Promise<string> {
    return hash(password, ARGON_OPTIONS);
  }

  async verify(passwordHash: string | null, password: string): Promise<boolean> {
    if (!passwordHash) {
      await this.burn(password);
      return false;
    }
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  }

  needsRehash(passwordHash: string): boolean {
    return needsRehash(passwordHash, ARGON_OPTIONS);
  }

  /** Spends the same work as a real verification so unknown accounts are not distinguishable by timing. */
  async burn(password: string): Promise<void> {
    this.dummyHash ??= this.hash('vellum-timing-equaliser');
    await verify(await this.dummyHash, password).catch(() => false);
  }
}
