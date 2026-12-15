import { cookies } from 'next/headers';
import { THEME_COOKIE, type Theme } from '@/config/theme';
import { isScene, SCENE_COOKIE, type Scene } from '@/lib/appearance';

export async function getTheme(): Promise<Theme> {
  const value = (await cookies()).get(THEME_COOKIE)?.value;
  return value === 'light' || value === 'dark' ? value : 'system';
}

export async function getScene(): Promise<Scene> {
  const value = (await cookies()).get(SCENE_COOKIE)?.value;
  return isScene(value) ? value : 'sakura';
}
