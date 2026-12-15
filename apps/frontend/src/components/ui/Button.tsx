import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Spinner } from './Spinner';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'blade-sm sheen bg-accent-gradient text-white uppercase tracking-[0.08em] hover:brightness-125 hover:-translate-y-px',
  secondary: 'bg-surface text-ink border border-line-strong shadow-card hover:border-accent/50 hover:text-accent-text',
  ghost: 'text-ink-2 hover:bg-accent-soft hover:text-ink',
  danger: 'blade-sm bg-danger text-white uppercase tracking-[0.08em] hover:brightness-110 dark:text-canvas',
  link: 'text-accent-text underline-offset-4 hover:underline px-0 h-auto',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3.5 text-[13px] gap-1.5 rounded-sm',
  md: 'h-10 px-5 text-sm gap-2 rounded-sm',
  lg: 'h-12 px-6 text-[15px] gap-2 rounded-sm',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
  fullWidth?: boolean;
}

export const buttonClasses = (variant: ButtonVariant = 'primary', size: ButtonSize = 'md', extra?: string) =>
  cn(
    'inline-flex shrink-0 items-center justify-center font-semibold whitespace-nowrap transition-[background-color,border-color,color,filter,transform,box-shadow] duration-200 select-none active:translate-y-px disabled:pointer-events-none disabled:opacity-50',
    SIZES[size],
    VARIANTS[variant],
    extra,
  );

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, icon, fullWidth, className, children, disabled, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses(variant, size, cn(fullWidth && 'w-full', className))}
      {...props}
    >
      {loading ? <Spinner label="Working" /> : icon}
      {children}
    </button>
  );
});
