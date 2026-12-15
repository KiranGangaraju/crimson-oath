import type { ReactNode } from 'react';
import { AuthLayout } from '@/components/layout/AuthLayout';

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <AuthLayout>{children}</AuthLayout>;
}
