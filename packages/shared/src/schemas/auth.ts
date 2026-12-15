import { z } from 'zod';
import { emailField, nameField, passwordField, refinePassword } from './common';

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Password is required').max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    firstName: nameField('First name'),
    lastName: nameField('Last name'),
    email: emailField,
    password: passwordField,
    confirmPassword: z.string().min(1, 'Confirm your password'),
    acceptTerms: z.boolean().refine((v) => v, 'You must accept the terms to continue'),
  })
  .superRefine((data, ctx) =>
    refinePassword(data, ctx, { password: 'password', confirm: 'confirmPassword', email: data.email }),
  );
export type RegisterInput = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({ email: emailField });
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: passwordField,
    confirmPassword: z.string().min(1, 'Confirm your password'),
  })
  .superRefine((data, ctx) =>
    refinePassword(data, ctx, { password: 'password', confirm: 'confirmPassword' }),
  );
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: passwordField,
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .superRefine((data, ctx) => {
    refinePassword(data, ctx, { password: 'newPassword', confirm: 'confirmPassword' });
    if (data.newPassword && data.newPassword === data.currentPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['newPassword'],
        message: 'New password must differ from your current password',
      });
    }
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
