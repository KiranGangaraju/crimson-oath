'use client';

import { Check, Palette } from 'lucide-react';
import { useState } from 'react';
import { Popover, usePopoverClose } from '@/components/ui/Popover';
import { SCENES, type Scene } from '@/lib/appearance';
import { cn } from '@/lib/cn';
import { applyScene } from './scene';

/** Miniature of a scene, painted with that scene's own tokens via data-scene. */
export function SceneSwatch({ scene, className }: { scene: Scene; className?: string }) {
  return (
    <span data-scene={scene} aria-hidden className={cn('relative block overflow-hidden rounded-lg border border-line', className)}>
      <span className="absolute inset-0 bg-[linear-gradient(180deg,var(--sky-top),var(--sky-mid)_60%,var(--sky-low))]" />
      <span className="absolute top-[18%] right-[18%] size-[22%] rounded-full bg-[var(--orb)] shadow-[0_0_10px_4px_var(--orb-glow)]" />
      <span className="absolute inset-x-0 bottom-0 h-[45%] bg-[var(--mtn-2)] [clip-path:polygon(0_60%,25%_20%,45%_55%,70%_10%,100%_50%,100%_100%,0_100%)]" />
      <span className="absolute inset-x-0 bottom-0 h-[25%] bg-[var(--mtn-4)] [clip-path:polygon(0_50%,30%_20%,60%_45%,100%_15%,100%_100%,0_100%)]" />
    </span>
  );
}

function SceneOptions({ value, onChange }: { value: Scene; onChange: (scene: Scene) => void }) {
  const close = usePopoverClose();
  return (
    <div role="radiogroup" aria-label="Scenery" className="grid w-64 grid-cols-2 gap-2 p-1">
      {SCENES.map((s) => (
        <button
          key={s.value}
          type="button"
          role="radio"
          aria-checked={value === s.value}
          onClick={() => {
            onChange(s.value);
            close();
          }}
          className={cn(
            'group rounded-xl p-1.5 text-left transition-colors hover:bg-accent-soft',
            value === s.value && 'bg-accent-soft ring-2 ring-accent',
          )}
        >
          <span className="relative block">
            <SceneSwatch scene={s.value} className="h-14 w-full" />
            {value === s.value && (
              <Check aria-hidden className="absolute top-1 right-1 size-4 rounded-full bg-accent p-0.5 text-accent-ink" />
            )}
          </span>
          <span className="mt-1.5 block text-[13px] font-medium text-ink">{s.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Header control for switching the scenery (and its accent colours). */
export function ScenePicker({ initial }: { initial: Scene }) {
  const [scene, setScene] = useState<Scene>(initial);
  return (
    <Popover
      align="end"
      triggerLabel="Change scenery"
      trigger={<Palette className="size-4" aria-hidden />}
      triggerClassName="flex size-9 items-center justify-center rounded-xl border border-line bg-surface text-ink-2 shadow-card transition-colors hover:text-accent-text"
      label="Scenery"
    >
      <p className="px-2 pt-1 pb-2 text-xs font-semibold tracking-[0.14em] text-ink-3 uppercase">Scenery</p>
      <SceneOptions
        value={scene}
        onChange={(next) => {
          setScene(next);
          applyScene(next);
        }}
      />
    </Popover>
  );
}
