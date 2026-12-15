import { z } from 'zod';
import { ALL_PERMISSIONS, FIELD_LIMITS, USER_STATUSES } from '../constants';
import { emailField, nameField, optionalText } from './common';

export const userCreateSchema = z.object({
  email: emailField,
  firstName: nameField('First name'),
  lastName: nameField('Last name'),
  roleId: z.uuid('Choose a role'),
  jobTitle: optionalText(FIELD_LIMITS.jobTitleMax, 'Job title'),
  department: optionalText(FIELD_LIMITS.departmentMax, 'Department'),
});
export type UserCreateInput = z.infer<typeof userCreateSchema>;

export const userUpdateSchema = z.object({
  firstName: nameField('First name'),
  lastName: nameField('Last name'),
  roleId: z.uuid('Choose a role'),
  status: z.enum(USER_STATUSES),
  jobTitle: optionalText(FIELD_LIMITS.jobTitleMax, 'Job title'),
  department: optionalText(FIELD_LIMITS.departmentMax, 'Department'),
});
export type UserUpdateInput = z.infer<typeof userUpdateSchema>;

export const roleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(FIELD_LIMITS.roleNameMax, `Name must be at most ${FIELD_LIMITS.roleNameMax} characters`),
  description: optionalText(FIELD_LIMITS.roleDescriptionMax, 'Description'),
  permissions: z
    .array(z.enum(ALL_PERMISSIONS as [string, ...string[]]))
    .min(1, 'Grant at least one permission'),
});
export type RoleInput = z.infer<typeof roleSchema>;
