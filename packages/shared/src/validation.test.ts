import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ageInYears, fileExtension, formatBytes, isFutureDate, isValidTimezone, normalizeEmail, parseIsoDate, passwordIssues, passwordStrength } from './validation';

describe('passwordIssues', () => {
  it('accepts a policy-compliant password', () => assert.deepEqual(passwordIssues('Harbor-Light-2048'), []));
  it('requires length and character classes', () => {
    assert.ok(passwordIssues('Ab1').some((m) => m.includes('12')));
    assert.ok(passwordIssues('alllowercase123').includes('Add an uppercase letter'));
    assert.ok(passwordIssues('ALLUPPERCASE123').includes('Add a lowercase letter'));
    assert.ok(passwordIssues('NoDigitsInHere!').includes('Add a number'));
  });
  it('rejects passwords containing the email name', () => {
    assert.ok(passwordIssues('Lovelace-Rules-1', 'lovelace@example.com').includes('Do not include your email name'));
  });
  it('rates strength from 0 to 4', () => {
    assert.equal(passwordStrength(''), 0);
    assert.ok(passwordStrength('Harbor-Light-2048-Quiet') >= 3);
  });
});

describe('helpers', () => {
  it('normalises emails', () => assert.equal(normalizeEmail('  Ada@Example.COM '), 'ada@example.com'));
  it('parses strict ISO dates only', () => {
    assert.ok(parseIsoDate('2024-02-29'));
    assert.equal(parseIsoDate('2023-02-29'), null);
    assert.equal(parseIsoDate('02/01/2024'), null);
  });
  it('computes age and future dates', () => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 20);
    assert.equal(ageInYears(d), 20);
    assert.equal(isFutureDate('2999-01-01'), true);
    assert.equal(isFutureDate('2000-01-01'), false);
  });
  it('validates time zones', () => {
    assert.equal(isValidTimezone('Europe/London'), true);
    assert.equal(isValidTimezone('Mars/Olympus'), false);
  });
  it('formats bytes and extensions', () => {
    assert.equal(formatBytes(0), '0 B');
    assert.equal(formatBytes(1536), '1.5 KB');
    assert.equal(fileExtension('Report.Final.PDF'), 'pdf');
    assert.equal(fileExtension('noext'), '');
  });
});
