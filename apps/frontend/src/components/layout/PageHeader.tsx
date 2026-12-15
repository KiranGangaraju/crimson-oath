import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

/**
 * Page title band with manga speed lines and an optional Japanese word as a watermark (e.g. 仲間, "comrades",
 * on People). The watermark is decorative; `kanjiMeaning` is announced instead.
 */
export function PageHeader({
  title,
  description,
  actions,
  back,
  eyebrow,
  kanji,
  kanjiMeaning,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
  eyebrow?: string;
  kanji?: string;
  kanjiMeaning?: string;
}) {
  return (
    <header className="relative mb-8 animate-rise">
      {kanji && (
        <div aria-hidden className="pointer-events-none absolute -top-6 right-0 -z-10 hidden h-36 w-[60%] sm:block">
          <div className="speed-lines absolute inset-0 opacity-70" />
          <span lang="ja" className="absolute top-1 right-2 font-kanji text-[104px] leading-none font-black text-accent opacity-[0.14] select-none">
            {kanji}
          </span>
        </div>
      )}
      {back && (
        <Link href={back.href} className="mb-4 inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface px-3 py-1 text-[13px] text-ink-2 shadow-card hover:text-ink">
          <ArrowLeft className="size-3.5" aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {(eyebrow || kanjiMeaning) && (
            <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase">
              <span className="h-px w-6 bg-accent-gradient" aria-hidden />
              <span className="text-gradient">{eyebrow ?? kanjiMeaning}</span>
              {kanji && eyebrow && kanjiMeaning && <span className="sr-only">({kanjiMeaning})</span>}
            </p>
          )}
          <h1 className="slash-underline inline-block pb-2 font-display text-[32px] leading-none font-bold tracking-tight break-words uppercase sm:text-[44px]">{title}</h1>
          {description && <p className="mt-2 max-w-2xl text-[15px] text-ink-2">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  );
}
