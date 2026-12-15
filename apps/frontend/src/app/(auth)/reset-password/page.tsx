import type { Metadata } from 'next';
import { ResetPasswordForm } from '@/features/auth/ResetPasswordForm';

export const metadata: Metadata = { title: 'Set password' };

export default function ResetPasswordPage() {
  return <ResetPasswordForm />;
}
