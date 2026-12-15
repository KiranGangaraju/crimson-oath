import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Oswald, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { ToastProvider } from '@/components/feedback/Toast';
import { getScene, getTheme } from '@/lib/theme';
import './globals.css';

const sans = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-jakarta', display: 'swap' });
const display = Oswald({ subsets: ['latin'], variable: '--font-oswald', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Crimson Oath', template: '%s · Crimson Oath' },
  description: 'Secure workspace for documents, projects and schedules.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#e9e2d9' },
    { media: '(prefers-color-scheme: dark)', color: '#070305' },
  ],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [theme, scene] = await Promise.all([getTheme(), getScene()]);
  return (
    <html lang="en" data-scene={scene} className={`${theme} ${sans.variable} ${display.variable} ${mono.variable}`}>
      <body className="min-h-dvh font-sans text-ink antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
