import type { ReactNode } from 'react';
import { Logo } from '@/components/shared/Logo';
import { SceneBackdrop } from '@/components/shared/SceneBackdrop';

const FEATURES = [
  { kanji: '守', title: 'Guarded', body: 'Argon2id, encrypted payloads, CSRF and rate limits.' },
  { kanji: '絆', title: 'Together', body: 'Projects, calendars and documents shared with your team.' },
  { kanji: '記', title: 'Recorded', body: 'Every action and API call is logged for review.' },
];

/** Full-bleed scenery with a hero line on the left and a frosted form card on the right. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
      <SceneBackdrop />
      <aside className="relative hidden flex-col justify-between p-12 lg:flex">
        <Logo href="/login" />
        <div className="max-w-xl animate-rise">
          <p lang="ja" aria-hidden className="mb-3 font-kanji text-2xl font-bold tracking-[0.3em] text-accent-text">新しい冒険</p>
          <p className="font-display text-[52px] leading-[1.05] font-black tracking-tight text-ink">
            Every project is
            <br />
            <span className="text-gradient">a new adventure.</span>
          </p>
          <p className="mt-5 max-w-md text-base leading-7 text-ink-2">
            Plan with your team, keep your documents safe, and see every step of the journey in one calm workspace.
          </p>
        </div>
        <ul className="stagger grid max-w-2xl grid-cols-3 gap-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="glow-frame rounded-xl border border-line bg-surface p-4 shadow-card">
              <span lang="ja" aria-hidden className="font-kanji text-2xl font-black text-accent-text">{f.kanji}</span>
              <span className="mt-1 block text-sm font-semibold text-ink">{f.title}</span>
              <span className="mt-0.5 block text-xs leading-5 text-ink-3">{f.body}</span>
            </li>
          ))}
        </ul>
      </aside>
      <main className="relative flex flex-col px-4 py-6 sm:px-8 lg:py-8 lg:pr-8 lg:pl-0">
        <Logo href="/login" className="lg:hidden" />
        <div className="glow-frame mx-auto my-auto w-full max-w-[460px] animate-rise rounded-[28px] border border-line bg-surface px-6 py-9 shadow-pop sm:px-9">
          {children}
        </div>
      </main>
    </div>
  );
}
