import { cookies } from 'next/headers';
import { THEME_COOKIE, type Theme } from '@/config/theme';

export async function getTheme(): Promise<Theme> {
  const value = (await cookies()).get(THEME_COOKIE)?.value;
  return value === 'light' || value === 'dark' ? value : 'system';
}
