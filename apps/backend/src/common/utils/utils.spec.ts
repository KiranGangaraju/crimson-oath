import { contentDisposition } from './http';
import { hmac, randomToken, safeEqual, sha256 } from './crypto';
import { paginated } from './pagination';
import { blankToNull, slugify } from './strings';

describe('utilities', () => {
  it('builds injection-safe Content-Disposition headers', () => {
    expect(contentDisposition('attachment', 'a"b\r\nc.pdf')).toBe(`attachment; filename="a_b__c.pdf"; filename*=UTF-8''a_b__c.pdf`);
    expect(contentDisposition('inline', 'résumé.pdf')).toContain("filename*=UTF-8''r%C3%A9sum%C3%A9.pdf");
  });

  it('generates unpredictable tokens and stable hashes', () => {
    expect(randomToken()).not.toBe(randomToken());
    expect(randomToken(32)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(safeEqual(hmac('k', 'v'), hmac('k', 'v'))).toBe(true);
    expect(safeEqual('a', 'ab')).toBe(false);
  });

  it('computes pagination metadata', () => {
    expect(paginated([1, 2], 41, 3, 20).meta).toEqual({ page: 3, pageSize: 20, total: 41, totalPages: 3 });
    expect(paginated([], 0, 1, 20).meta.totalPages).toBe(1);
  });

  it('normalises strings', () => {
    expect(blankToNull('   ')).toBeNull();
    expect(blankToNull(' x ')).toBe('x');
    expect(slugify('Senior Réviewer!!')).toBe('senior-reviewer');
  });
});
