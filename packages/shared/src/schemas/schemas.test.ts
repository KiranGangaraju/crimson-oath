import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { changePasswordSchema, documentMetadataSchema, profileSchema, registerSchema, roleSchema, validateDocumentFile } from './index';

const base = { title: 'Budget', description: '', categoryId: '', visibility: 'PRIVATE' as const, tags: [], sharedWithIds: [], reviewDate: '' };
const fieldErrors = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  result.error?.issues.map((i) => i.path.join('.')) ?? [];

describe('registerSchema', () => {
  const valid = { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', password: 'Harbor-Light-2048', confirmPassword: 'Harbor-Light-2048', acceptTerms: true };
  it('accepts valid input and trims names', () => {
    const r = registerSchema.safeParse({ ...valid, firstName: '  Ada ' });
    assert.ok(r.success);
    assert.equal(r.data.firstName, 'Ada');
  });
  it('rejects mismatches, weak passwords and missing terms', () => {
    const r = registerSchema.safeParse({ ...valid, password: 'weak', confirmPassword: 'other', acceptTerms: false });
    assert.deepEqual(fieldErrors(r).sort(), ['acceptTerms', 'confirmPassword', 'password']);
  });
  it('rejects invalid names', () => assert.deepEqual(fieldErrors(registerSchema.safeParse({ ...valid, lastName: '<script>' })), ['lastName']));
});

describe('changePasswordSchema', () => {
  it('requires a different new password', () => {
    const r = changePasswordSchema.safeParse({ currentPassword: 'Harbor-Light-2048', newPassword: 'Harbor-Light-2048', confirmPassword: 'Harbor-Light-2048' });
    assert.deepEqual(fieldErrors(r), ['newPassword']);
  });
});

describe('documentMetadataSchema', () => {
  it('accepts minimal metadata', () => assert.ok(documentMetadataSchema.safeParse(base).success));
  it('requires recipients for shared documents', () => {
    assert.deepEqual(fieldErrors(documentMetadataSchema.safeParse({ ...base, visibility: 'SHARED' })), ['sharedWithIds']);
  });
  it('rejects duplicate tags, bad tags and past review dates', () => {
    const r = documentMetadataSchema.safeParse({ ...base, tags: ['Q1', 'q1', 'bad<tag>'], reviewDate: '2000-01-01' });
    assert.deepEqual([...new Set(fieldErrors(r))].sort(), ['reviewDate', 'tags', 'tags.2']);
  });
});

describe('validateDocumentFile', () => {
  it('checks emptiness, size and type', () => {
    assert.equal(validateDocumentFile({ name: 'a.pdf', size: 10 }), null);
    assert.match(validateDocumentFile({ name: 'a.pdf', size: 0 }) ?? '', /empty/);
    assert.match(validateDocumentFile({ name: 'a.pdf', size: 26 * 1024 * 1024 }) ?? '', /or smaller/);
    assert.match(validateDocumentFile({ name: 'a.exe', size: 10 }) ?? '', /not supported/);
  });
});

describe('profileSchema', () => {
  const valid = { firstName: 'Ada', lastName: 'L', jobTitle: '', department: '', phone: '', bio: '', timezone: '', dateOfBirth: '' };
  it('accepts empty optional fields', () => assert.ok(profileSchema.safeParse(valid).success));
  it('validates phone, timezone and age', () => {
    const r = profileSchema.safeParse({ ...valid, phone: 'abc', timezone: 'Nowhere/City', dateOfBirth: new Date().toISOString().slice(0, 10) });
    assert.deepEqual(fieldErrors(r).sort(), ['dateOfBirth', 'phone', 'timezone']);
  });
});

describe('roleSchema', () => {
  it('requires at least one known permission', () => {
    assert.deepEqual(fieldErrors(roleSchema.safeParse({ name: 'Auditor', description: '', permissions: [] })), ['permissions']);
    assert.ok(!roleSchema.safeParse({ name: 'Auditor', description: '', permissions: ['root.everything'] }).success);
    assert.ok(roleSchema.safeParse({ name: 'Auditor', description: '', permissions: ['activity.read'] }).success);
  });
});
