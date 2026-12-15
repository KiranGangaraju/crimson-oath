import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/feedback/Toast';
import { ApiError } from '@/lib/api/errors';

const replace = vi.fn();
let search = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => search,
  usePathname: () => '/login',
}));
const post = vi.fn();
vi.mock('@/lib/api/client', () => ({ api: { post: (...args: unknown[]) => post(...args) } }));

const { LoginForm } = await import('@/features/auth/LoginForm');
const { RegisterForm } = await import('@/features/auth/RegisterForm');
const { ForgotPasswordForm } = await import('@/features/auth/ForgotPasswordForm');
const { safeNext } = await import('@/features/auth/useAuthForm');

const wrap = (ui: ReactNode) => render(<ToastProvider>{ui}</ToastProvider>);

beforeEach(() => {
  post.mockReset();
  replace.mockReset();
  search = new URLSearchParams();
});

describe('LoginForm', () => {
  it('validates on blur with accessible error messages', async () => {
    const user = userEvent.setup();
    wrap(<LoginForm />);
    const email = screen.getByLabelText(/email/i);
    await user.type(email, 'not-an-email');
    await user.tab();
    const message = await screen.findByText('Enter a valid email address');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email.getAttribute('aria-describedby')).toContain(message.id);
  });

  it('blocks submission until valid and does not call the API', async () => {
    const user = userEvent.setup();
    wrap(<LoginForm />);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('signs in and redirects only to safe local paths', async () => {
    search = new URLSearchParams('next=/documents?page=2');
    post.mockResolvedValue({ id: 'u1' });
    const user = userEvent.setup();
    wrap(<LoginForm />);
    await user.type(screen.getByLabelText(/email/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/^password/i), 'whatever-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/documents?page=2'));
    expect(post).toHaveBeenCalledWith('/auth/login', { email: 'ada@example.com', password: 'whatever-password' });
  });

  it('shows the server error as a form-level alert', async () => {
    post.mockRejectedValue(new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.'));
    const user = userEvent.setup();
    wrap(<LoginForm />);
    await user.type(screen.getByLabelText(/email/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/^password/i), 'wrong-password-1');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Incorrect email or password.')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('offers to resend verification for unverified accounts', async () => {
    post.mockRejectedValue(new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Verify your email address before signing in.'));
    const user = userEvent.setup();
    wrap(<LoginForm />);
    await user.type(screen.getByLabelText(/email/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/^password/i), 'some-password-1');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('button', { name: 'Resend link' })).toBeInTheDocument();
  });
});

describe('safeNext', () => {
  it.each([
    [null, '/dashboard'],
    ['https://evil.example', '/dashboard'],
    ['//evil.example', '/dashboard'],
    ['/\\evil.example', '/dashboard'],
    ['/users/1', '/users/1'],
  ])('%s → %s', (input, expected) => expect(safeNext(input)).toBe(expected));
});

describe('RegisterForm', () => {
  const fill = async (user: ReturnType<typeof userEvent.setup>, password: string, confirm: string) => {
    await user.type(screen.getByLabelText(/first name/i), 'Ada');
    await user.type(screen.getByLabelText(/last name/i), 'Lovelace');
    await user.type(screen.getByLabelText(/work email/i), 'ada@example.com');
    await user.type(screen.getByLabelText(/^password/i), password);
    await user.type(screen.getByLabelText(/confirm password/i), confirm);
  };

  it('enforces password policy, confirmation and terms', async () => {
    const user = userEvent.setup();
    wrap(<RegisterForm />);
    await fill(user, 'short', 'different');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText(/at least 12 characters/i)).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
    expect(screen.getByText('You must accept the terms to continue')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('submits without the confirmation field and maps field errors from the API', async () => {
    post.mockRejectedValueOnce(new ApiError(400, 'VALIDATION_FAILED', 'Check the highlighted fields', [{ field: 'email', message: 'Use a different email' }]));
    const user = userEvent.setup();
    wrap(<RegisterForm />);
    await fill(user, 'Harbor-Light-2048', 'Harbor-Light-2048');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Use a different email')).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith('/auth/register', {
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      password: 'Harbor-Light-2048',
      acceptTerms: true,
    });
  });
});

describe('ForgotPasswordForm', () => {
  it('shows the same confirmation regardless of account existence', async () => {
    post.mockResolvedValue({ message: 'ok' });
    const user = userEvent.setup();
    wrap(<ForgotPasswordForm />);
    await user.type(screen.getByLabelText(/email/i), 'nobody@example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByText(/If an account exists/)).toBeInTheDocument();
  });
});
