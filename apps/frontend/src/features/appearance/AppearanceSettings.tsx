'use client';

import { ImagePlus, Trash2 } from 'lucide-react';
import { useRef, useState, useSyncExternalStore } from 'react';
import { useToast } from '@/components/feedback/Toast';
import { Button } from '@/components/ui/Button';
import { prepareWallpaper, SCENES, wallpaperStore, type Scene } from '@/lib/appearance';
import { cn } from '@/lib/cn';
import { SceneSwatch } from './ScenePicker';
import { applyScene, currentScene } from './scene';

const subscribeScene = (callback: () => void) => {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-scene'] });
  return () => observer.disconnect();
};

/** Scenery and personal wallpaper. Both live in this browser only; nothing is uploaded. */
export function AppearanceSettings() {
  const scene = useSyncExternalStore(subscribeScene, currentScene, () => 'sakura' as Scene);
  const wallpaper = useSyncExternalStore(wallpaperStore.subscribe, wallpaperStore.get, wallpaperStore.getServer);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      wallpaperStore.set(await prepareWallpaper(file));
      toast.success('Wallpaper set. It is stored in this browser only.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not use that image.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="space-y-10">
      <section aria-labelledby="scenery-heading">
        <h2 id="scenery-heading" className="font-display text-lg font-bold">Scenery</h2>
        <p className="mt-1 text-sm text-ink-3">Each scene changes the landscape and the accent colours, in both light and dark mode.</p>
        <div role="radiogroup" aria-labelledby="scenery-heading" className="mt-4 grid gap-3 sm:grid-cols-2">
          {SCENES.map((s) => (
            <button
              key={s.value}
              type="button"
              role="radio"
              aria-checked={scene === s.value}
              onClick={() => applyScene(s.value)}
              className={cn(
                'group flex items-center gap-4 rounded-2xl border border-line bg-surface-2 p-3 text-left transition-all hover:-translate-y-0.5 hover:border-accent/50',
                scene === s.value && 'border-accent shadow-glow',
              )}
            >
              <SceneSwatch scene={s.value} className="h-16 w-24 shrink-0" />
              <span>
                <span className="block font-semibold text-ink">{s.label}</span>
                <span className="block text-[13px] text-ink-3">{s.hint}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="wallpaper-heading">
        <h2 id="wallpaper-heading" className="font-display text-lg font-bold">Your own wallpaper</h2>
        <p className="mt-1 max-w-xl text-sm text-ink-3">
          Use any image you like (a favourite anime still, a photo of your hometown…) behind the app. It is resized and kept in this
          browser only, never uploaded to the server.
        </p>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="halftone relative h-28 w-48 overflow-hidden rounded-2xl border border-line bg-surface-2">
            {wallpaper ? (
              // eslint-disable-next-line @next/next/no-img-element -- local data URL preview
              <img src={wallpaper} alt="Current wallpaper preview" className="size-full object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center text-xs text-ink-3">Using scenery</span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={input}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              id="wallpaper-file"
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
            <Button icon={<ImagePlus className="size-4" />} loading={busy} onClick={() => input.current?.click()}>
              {wallpaper ? 'Change wallpaper' : 'Choose image'}
            </Button>
            {wallpaper && (
              <Button variant="secondary" icon={<Trash2 className="size-4" />} onClick={() => wallpaperStore.set(null)}>
                Back to scenery
              </Button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
