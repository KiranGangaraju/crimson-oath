import type { ReactNode } from 'react';

/** Original lines of encouragement (Japanese with an English gloss), rotated by day of year. */
const LINES = [
  { ja: '強くなければ、何も守れない。', en: 'Without strength, you protect nothing.' },
  { ja: '限界を超えろ。', en: 'Break past your limits.' },
  { ja: '血を流しても、前へ進め。', en: 'Bleed if you must, but keep moving forward.' },
  { ja: '影の中で、牙を研げ。', en: 'Sharpen your fangs in the shadows.' },
  { ja: '何度倒れても、立ち上がれ。', en: 'However many times you fall, stand back up.' },
];

function lineOfTheDay(date = new Date()) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const day = Math.floor((date.getTime() - start) / 86_400_000);
  return LINES[day % LINES.length]!;
}

/** Dashboard hero: greeting, a daily line, and quick actions on a gradient panel with manga speed lines. */
export function HeroBanner({ title, subtitle, actions }: { title: ReactNode; subtitle: ReactNode; actions?: ReactNode }) {
  const line = lineOfTheDay();
  return (
    <section className="glow-frame relative mb-8 overflow-hidden blade rounded-md border border-line bg-surface p-6 shadow-card animate-rise sm:p-8">
      <div aria-hidden className="absolute inset-0 bg-accent-gradient opacity-[0.12]" />
      <div aria-hidden className="speed-lines absolute inset-y-0 right-0 w-2/3 opacity-80" />
      <div aria-hidden className="absolute -right-16 -bottom-24 size-72 rounded-full bg-accent-gradient opacity-25 blur-3xl" />
      <svg aria-hidden viewBox="0 0 400 200" className="absolute top-0 right-0 hidden h-full w-1/2 opacity-60 sm:block" preserveAspectRatio="none">
        <path d="M20 190 Q 200 90 390 10" fill="none" className="stroke-accent" strokeWidth="4" strokeLinecap="round" pathLength={1} strokeDasharray="1" style={{ animation: 'slash-in 700ms cubic-bezier(.2,.9,.2,1) 150ms both' }} />
        <path d="M80 200 Q 240 120 400 60" fill="none" className="stroke-accent" strokeWidth="1.5" strokeLinecap="round" pathLength={1} strokeDasharray="1" opacity="0.6" style={{ animation: 'slash-in 700ms cubic-bezier(.2,.9,.2,1) 320ms both' }} />
      </svg>
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="mb-2 inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase">
            <span className="h-px w-6 bg-accent-gradient" aria-hidden />
            <span className="text-gradient">Overview</span>
          </p>
          <h1 className="font-display text-[36px] leading-none font-bold tracking-tight uppercase sm:text-[52px]" suppressHydrationWarning>
            {title}
          </h1>
          <p className="mt-2 text-[15px] text-ink-2">{subtitle}</p>
          <figure className="mt-5 border-l-2 border-accent pl-4">
            <blockquote lang="ja" className="font-kanji text-lg font-bold text-ink">{line.ja}</blockquote>
            <figcaption className="mt-0.5 text-[13px] text-ink-3 italic">{line.en}</figcaption>
          </figure>
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
    </section>
  );
}
