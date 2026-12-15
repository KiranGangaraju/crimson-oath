'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { THEME_COOKIE, type Theme } from '@/config/theme';
import { cn } from '@/lib/cn';

export type { Theme };
const OPTIONS: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

/** Theme is a class on <html> persisted in a cookie, so the server renders the right theme with no flash. */
export function ThemeToggle({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState<Theme>(initial);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark', 'system');
    root.classList.add(theme);
    document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
  }, [theme]);

  return (
    <div role="radiogroup" aria-label="Colour theme" className="inline-flex rounded-xl border border-line bg-surface p-1 shadow-card">
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          aria-label={label}
          title={label}
          onClick={() => setTheme(value)}
          className={cn('flex size-7 items-center justify-center rounded-lg transition-all duration-200', theme === value ? 'bg-accent-gradient text-white shadow-glow' : 'text-ink-3 hover:text-ink')}
        >
          <Icon className="size-3.5" />
        </button>
      ))}
    </div>
  );
}
