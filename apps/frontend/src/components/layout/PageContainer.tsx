import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function PageContainer({ children, className, width = 'wide' }: { children: ReactNode; className?: string; width?: 'narrow' | 'wide' }) {
  return <div className={cn('mx-auto w-full px-4 py-6 sm:px-6 lg:px-10 lg:py-10', width === 'narrow' ? 'max-w-4xl' : 'max-w-7xl', className)}>{children}</div>;
}
