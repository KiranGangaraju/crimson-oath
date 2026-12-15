/** Appearance preferences that only the browser needs: scene (cookie, so the server renders it) and wallpaper. */
export const SCENES = [
  { value: 'bloodmoon', label: 'Blood moon', hint: 'Crimson moon over a scorched battlefield' },
  { value: 'inferno', label: 'Inferno', hint: 'Burning ridges and rising embers' },
  { value: 'shadow', label: 'Shadow monarch', hint: 'Violet void and shadow soldiers' },
  { value: 'steel', label: 'Steel storm', hint: 'Cold blades under a storm sky' },
] as const;
export type Scene = (typeof SCENES)[number]['value'];
export const SCENE_COOKIE = 'vellum_scene';
/** Remembers whether the desktop sidebar is collapsed to an icon rail. */
export const SIDEBAR_COOKIE = 'vellum_sidebar';

export function isScene(value: string | undefined): value is Scene {
  return SCENES.some((s) => s.value === value);
}

const WALLPAPER_KEY = 'vellum_wallpaper';
const CHANGE_EVENT = 'vellum:wallpaper';
const MAX_EDGE = 2200;

/** Wallpaper lives in this browser only (localStorage), so personal images never leave the device. */
export const wallpaperStore = {
  subscribe(callback: () => void): () => void {
    window.addEventListener(CHANGE_EVENT, callback);
    window.addEventListener('storage', callback);
    return () => {
      window.removeEventListener(CHANGE_EVENT, callback);
      window.removeEventListener('storage', callback);
    };
  },
  get(): string | null {
    try {
      return window.localStorage.getItem(WALLPAPER_KEY);
    } catch {
      return null;
    }
  },
  getServer(): string | null {
    return null;
  },
  set(value: string | null): void {
    if (value) window.localStorage.setItem(WALLPAPER_KEY, value);
    else window.localStorage.removeItem(WALLPAPER_KEY);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  },
};

/** Downscales an image file to a JPEG data URL small enough for localStorage (~1 MB). */
export async function prepareWallpaper(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error('Choose a PNG, JPEG, WebP or GIF image.');
  if (file.size > 15 * 1024 * 1024) throw new Error('Choose an image under 15 MB.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.86, 0.75, 0.62, 0.5]) {
    const url = canvas.toDataURL('image/jpeg', quality);
    if (url.length < 3_500_000) return url;
  }
  throw new Error('That image is too detailed to store. Try a smaller one.');
}
