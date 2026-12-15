/** Shared by server (reads the cookie) and client (writes it); must not live in a 'use client' module. */
export type Theme = 'light' | 'dark' | 'system';
export const THEME_COOKIE = 'vellum_theme';
