import { cookies } from 'next/headers';
import { THEME_COOKIE, type Theme } from '@/config/theme';
import { isScene, SCENE_COOKIE, SIDEBAR_COOKIE, type Scene } from '@/lib/appearance';

export async function getTheme(): Promise<Theme> {
  const value = (await cookies()).get(THEME_COOKIE)?.value;
  // Dark is the house style; the cookie only exists once someone picks a theme.
  return value === 'light' || value === 'system' ? value : 'dark';
}

export async function getScene(): Promise<Scene> {
  const value = (await cookies()).get(SCENE_COOKIE)?.value;
  return isScene(value) ? value : 'bloodmoon';
}

export async function getSidebarCollapsed(): Promise<boolean> {
  return (await cookies()).get(SIDEBAR_COOKIE)?.value === 'collapsed';
}
