import { SCENE_COOKIE, type Scene } from '@/lib/appearance';

/** Applies a scene immediately and remembers it for server rendering. */
export function applyScene(scene: Scene): void {
  document.documentElement.dataset.scene = scene;
  document.cookie = `${SCENE_COOKIE}=${scene}; path=/; max-age=31536000; samesite=lax`;
}

export function currentScene(): Scene {
  return (document.documentElement.dataset.scene as Scene | undefined) ?? 'bloodmoon';
}
