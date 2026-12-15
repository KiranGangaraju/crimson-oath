import type { ReactNode } from 'react';

export function AuthHeading({ title, description }: { title: ReactNode; description?: ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="font-display text-[32px] leading-tight font-medium tracking-tight">{title}</h1>
      {description && <p className="mt-2 text-[15px] text-ink-3">{description}</p>}
    </div>
  );
}
