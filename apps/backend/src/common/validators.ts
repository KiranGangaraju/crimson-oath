import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  registerDecorator,
  type ValidationArguments,
} from 'class-validator';
import { FIELD_LIMITS, NAME_REGEX, PASSWORD_POLICY, normalizeEmail, passwordIssues } from '@vellum/shared';

const trim = Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value));

export const IsAccountEmail = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? normalizeEmail(value) : value)),
    IsString(),
    MaxLength(FIELD_LIMITS.emailMax),
    IsEmail({}, { message: 'Enter a valid email address' }),
  );

export const IsPersonName = (label: string) =>
  applyDecorators(
    trim,
    IsString(),
    MinLength(1, { message: `${label} is required` }),
    MaxLength(FIELD_LIMITS.nameMax),
    Matches(NAME_REGEX, { message: `${label} can only contain letters, spaces, apostrophes and hyphens` }),
  );

export const TrimmedText = (max: number) => applyDecorators(trim, IsString(), MaxLength(max));

/** Enforces the shared password policy; optionally checks against a sibling email property. */
export function MeetsPasswordPolicy(emailProperty?: string): PropertyDecorator {
  return (target: object, propertyName: string | symbol) => {
    registerDecorator({
      name: 'meetsPasswordPolicy',
      target: target.constructor,
      propertyName: String(propertyName),
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          if (typeof value !== 'string' || value.length > PASSWORD_POLICY.maxLength) return false;
          const email = emailProperty ? (args.object as Record<string, unknown>)[emailProperty] : undefined;
          return passwordIssues(value, typeof email === 'string' ? email : undefined).length === 0;
        },
        defaultMessage(args: ValidationArguments) {
          const email = emailProperty ? (args.object as Record<string, unknown>)[emailProperty] : undefined;
          const value = typeof args.value === 'string' ? args.value : '';
          return passwordIssues(value, typeof email === 'string' ? email : undefined)[0] ?? 'Password does not meet the policy';
        },
      },
    });
  };
}
