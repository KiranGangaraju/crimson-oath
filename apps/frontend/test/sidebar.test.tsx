import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Sidebar } from '@/components/layout/Sidebar';

vi.mock('next/navigation', () => ({ usePathname: () => '/projects' }));
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => ({ can: () => true }) }));

describe('Sidebar', () => {
  it('collapses to an icon rail, keeps links accessible and remembers the choice', () => {
    render(<Sidebar />);
    const toggle = screen.getByRole('button', { name: 'Collapse sidebar' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('覚悟を決めろ')).toBeVisible();

    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute('aria-expanded', 'false');
    expect(document.cookie).toContain('vellum_sidebar=collapsed');
    // Labels are visually hidden but still name the links; the active page stays marked.
    expect(screen.getByRole('link', { name: 'Projects' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Projects' })).toHaveAttribute('title', 'Projects');
    expect(screen.getByText('覚悟')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    expect(document.cookie).toContain('vellum_sidebar=open');
  });

  it('starts collapsed when the cookie says so', () => {
    render(<Sidebar initialCollapsed />);
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument();
  });
});
