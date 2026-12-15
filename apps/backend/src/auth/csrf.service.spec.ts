import { CsrfService } from './csrf.service';
import type { AppConfigService } from '../config/app-config.service';

describe('CsrfService', () => {
  const service = new CsrfService({ jwtAccessSecret: 'x'.repeat(40) } as AppConfigService);
  const other = new CsrfService({ jwtAccessSecret: 'y'.repeat(40) } as AppConfigService);

  it('issues signed tokens that verify only with the same secret', () => {
    const token = service.issue();
    expect(service.isValid(token)).toBe(true);
    expect(other.isValid(token)).toBe(false);
  });

  it('rejects tampered, malformed or oversized tokens', () => {
    const [value, sig] = service.issue().split('.');
    expect(service.isValid(`${value}x.${sig}`)).toBe(false);
    expect(service.isValid(value)).toBe(false);
    expect(service.isValid(undefined)).toBe(false);
    expect(service.isValid('a'.repeat(200))).toBe(false);
  });

  it('requires header and cookie to match', () => {
    const a = service.issue();
    const b = service.issue();
    expect(service.matches(a, a)).toBe(true);
    expect(service.matches(a, b)).toBe(false);
    expect(service.matches(a, undefined)).toBe(false);
  });
});
