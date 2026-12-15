import type { ReactNode } from 'react';

/** Original lines of encouragement (Japanese with an English gloss), rotated by day of year. */
const LINES = [
  { ja: '歩き続ける者に、道は開ける。', en: 'The path opens for those who keep walking.' },
  { ja: '小さな一歩も、冒険の始まり。', en: 'Even a small step begins an adventure.' },
  { ja: '仲間と一緒なら、山も越えられる。', en: 'With your comrades, even mountains can be crossed.' },
  { ja: '今日の努力が、明日の力になる。', en: "Today's effort becomes tomorrow's strength." },
  { ja: '夜明け前が、いちばん暗い。', en: 'It is darkest just before the dawn.' },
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
    <section className="glow-frame relative mb-8 overflow-hidden rounded-[28px] border border-line bg-surface p-6 shadow-card animate-rise sm:p-8">
      <div aria-hidden className="absolute inset-0 bg-accent-gradient opacity-[0.12]" />
      <div aria-hidden className="speed-lines absolute inset-y-0 right-0 w-2/3 opacity-80" />
      <div aria-hidden className="absolute -right-16 -bottom-24 size-72 rounded-full bg-accent-gradient opacity-25 blur-3xl" />
      <svg aria-hidden viewBox="-12 -12 24 24" className="absolute top-6 right-8 hidden size-24 animate-[spin_40s_linear_infinite] opacity-30 sm:block">
        {[0, 72, 144, 216, 288].map((deg) => (
          <ellipse key={deg} cx="0" cy="-5.4" rx="3.6" ry="5.6" transform={`rotate(${deg})`} className="fill-accent" />
        ))}
      </svg>
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="mb-2 inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase">
            <span className="h-px w-6 bg-accent-gradient" aria-hidden />
            <span className="text-gradient">Overview</span>
          </p>
          <h1 className="font-display text-[32px] leading-tight font-black tracking-tight sm:text-[42px]" suppressHydrationWarning>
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
