import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RegisterDto } from './auth/dto/auth.dto';
import { UploadDocumentDto } from './documents/dto/documents.dto';
import { UpdateProfileDto } from './profiles/dto/profile.dto';
import { CreateRoleDto } from './roles/dto/roles.dto';
import { validateEnv } from './config/env.validation';

const errorsFor = async <T extends object>(cls: new () => T, plain: object) =>
  (await validate(plainToInstance(cls, plain), { whitelist: true, forbidNonWhitelisted: true })).map((e) => e.property);

describe('DTO validation', () => {
  const registration = { firstName: 'Ada', lastName: 'Lovelace', email: ' Ada@Example.COM ', password: 'Analytical-Engine-1843', acceptTerms: true };

  it('normalises email and accepts a valid registration', async () => {
    const dto = plainToInstance(RegisterDto, registration);
    expect(dto.email).toBe('ada@example.com');
    expect(await validate(dto)).toHaveLength(0);
  });

  it('enforces the password policy, including email-derived passwords', async () => {
    expect(await errorsFor(RegisterDto, { ...registration, password: 'alllowercase123' })).toEqual(['password']);
    expect(await errorsFor(RegisterDto, { ...registration, password: 'Ada@example-Pass1' })).toEqual([]);
    expect(await errorsFor(RegisterDto, { ...registration, email: 'lovelace@x.io', password: 'Lovelace-Secure-1' })).toEqual(['password']);
    expect(await errorsFor(RegisterDto, { ...registration, acceptTerms: false })).toEqual(['acceptTerms']);
  });

  it('rejects unexpected properties to prevent mass assignment', async () => {
    expect(await errorsFor(RegisterDto, { ...registration, status: 'ACTIVE' })).toContain('status');
  });

  it('coerces multipart arrays and validates document metadata', async () => {
    const dto = plainToInstance(UploadDocumentDto, { title: 'Plan', tags: 'single', sharedWithIds: '' });
    expect(dto.tags).toEqual(['single']);
    expect(dto.sharedWithIds).toBeUndefined();
    expect(await errorsFor(UploadDocumentDto, { title: 'P' })).toEqual(['title']);
    expect(await errorsFor(UploadDocumentDto, { title: 'Plan', tags: ['ok', '<bad>'] })).toEqual(['tags']);
    expect(await errorsFor(UploadDocumentDto, { title: 'Plan', reviewDate: '01/02/2030' })).toEqual(['reviewDate']);
  });

  it('validates profile fields and allows clearing optional ones', async () => {
    expect(await errorsFor(UpdateProfileDto, { phone: '+1 (415) 555-0100', timezone: '' })).toEqual([]);
    expect(await errorsFor(UpdateProfileDto, { phone: 'abc', firstName: '123' })).toEqual(['firstName', 'phone']);
  });

  it('only accepts known permissions on roles', async () => {
    expect(await errorsFor(CreateRoleDto, { name: 'Ops', permissions: ['users.read'] })).toEqual([]);
    expect(await errorsFor(CreateRoleDto, { name: 'Ops', permissions: ['root'] })).toEqual(['permissions']);
    expect(await errorsFor(CreateRoleDto, { name: 'Ops', permissions: [] })).toEqual(['permissions']);
  });
});

describe('environment validation', () => {
  const base = { FRONTEND_URL: 'http://localhost:3000', DATABASE_URL: 'postgresql://u:p@h/db', JWT_ACCESS_SECRET: 's'.repeat(32) };

  it('applies defaults to a minimal valid configuration', () => {
    expect(validateEnv(base)).toMatchObject({ PORT: 3001, ACCESS_TOKEN_TTL_SECONDS: 900, COOKIE_SECURE: false });
  });

  it('rejects weak secrets and unsafe production settings', () => {
    expect(() => validateEnv({ ...base, JWT_ACCESS_SECRET: 'short' })).toThrow(/at least 32/);
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow(/COOKIE_SECURE/);
    expect(() => validateEnv({ ...base, RATE_LIMIT_DISABLED: 'true' })).toThrow(/NODE_ENV=test/);
  });
});
