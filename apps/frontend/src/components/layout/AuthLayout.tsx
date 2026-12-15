import type { ReactNode } from 'react';
import { Logo } from '@/components/shared/Logo';

/** Split layout: a calm editorial panel beside a focused form column. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="paper-grain relative hidden flex-col justify-between overflow-hidden border-r border-line bg-sunken p-12 lg:flex">
        <Logo href="/login" />
        <div className="relative max-w-md">
          <p className="font-display text-[40px] leading-[1.1] font-medium tracking-tight text-ink">
            Every document,
            <br />
            <em className="text-accent-text">kept with care.</em>
          </p>
          <p className="mt-5 text-[15px] leading-7 text-ink-2">
            Vellum verifies every upload, stores it privately and records who touched what — so your team can share confidently.
          </p>
        </div>
        <ul className="relative grid grid-cols-3 gap-4 text-xs text-ink-3">
          <li><span className="block font-display text-lg text-ink">Argon2id</span>password hashing</li>
          <li><span className="block font-display text-lg text-ink">Verified</span>file content checks</li>
          <li><span className="block font-display text-lg text-ink">Audited</span>activity history</li>
        </ul>
        <svg aria-hidden viewBox="0 0 400 400" className="absolute -right-24 -bottom-24 size-[420px] text-line-strong opacity-60">
          {Array.from({ length: 9 }, (_, i) => (
            <circle key={i} cx="200" cy="200" r={40 + i * 20} fill="none" stroke="currentColor" strokeWidth="0.75" />
          ))}
        </svg>
      </aside>
      <main className="flex flex-col px-5 py-8 sm:px-10">
        <Logo href="/login" className="lg:hidden" />
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10 animate-rise">{children}</div>
      </main>
    </div>
  );
}
