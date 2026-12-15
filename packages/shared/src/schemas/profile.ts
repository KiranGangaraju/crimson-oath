import { z } from 'zod';
import { FIELD_LIMITS } from '../constants';
import {
  MIN_AGE_YEARS,
  PHONE_REGEX,
  ageInYears,
  isValidTimezone,
  parseIsoDate,
} from '../validation';
import { nameField, optionalText } from './common';

export const profileSchema = z
  .object({
    firstName: nameField('First name'),
    lastName: nameField('Last name'),
    jobTitle: optionalText(FIELD_LIMITS.jobTitleMax, 'Job title'),
    department: optionalText(FIELD_LIMITS.departmentMax, 'Department'),
    phone: optionalText(FIELD_LIMITS.phoneMax, 'Phone'),
    bio: optionalText(FIELD_LIMITS.bioMax, 'Bio'),
    timezone: z.string().trim().max(64),
    dateOfBirth: z.string().trim(),
  })
  .superRefine((data, ctx) => {
    if (data.phone && !PHONE_REGEX.test(data.phone)) {
      ctx.addIssue({ code: 'custom', path: ['phone'], message: 'Enter a valid phone number, e.g. +1 415 555 0100' });
    }
    if (data.timezone && !isValidTimezone(data.timezone)) {
      ctx.addIssue({ code: 'custom', path: ['timezone'], message: 'Choose a valid time zone' });
    }
    if (data.dateOfBirth) {
      const dob = parseIsoDate(data.dateOfBirth);
      if (!dob) {
        ctx.addIssue({ code: 'custom', path: ['dateOfBirth'], message: 'Enter a valid date' });
      } else if (dob.getTime() > Date.now()) {
        ctx.addIssue({ code: 'custom', path: ['dateOfBirth'], message: 'Date of birth cannot be in the future' });
      } else if (ageInYears(dob) < MIN_AGE_YEARS) {
        ctx.addIssue({ code: 'custom', path: ['dateOfBirth'], message: `You must be at least ${MIN_AGE_YEARS} years old` });
      } else if (ageInYears(dob) > 120) {
        ctx.addIssue({ code: 'custom', path: ['dateOfBirth'], message: 'Enter a realistic date of birth' });
      }
    }
  });
export type ProfileInput = z.infer<typeof profileSchema>;
