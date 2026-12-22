import type { Metadata } from 'next';
import { Playfair_Display, Roboto, Noto_Sans_Arabic } from 'next/font/google';
import './globals.css';
import { getCurrentLanguage } from '@/lib/i18n/language';
import { isRtl } from '@/lib/i18n/core';

const playfair = Playfair_Display({
  subsets: ['latin', 'latin-ext', 'cyrillic'],
  weight: ['400', '700'],
  variable: '--font-playfair',
  display: 'swap',
});

const notoArabic = Noto_Sans_Arabic({
  subsets: ['arabic'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-arabic',
  display: 'swap',
});

const roboto = Roboto({
  subsets: ['latin', 'latin-ext', 'cyrillic'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'INSARAG Training Platform',
  description: 'INSARAG online training platform',
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const language = await getCurrentLanguage();
  return (
    <html lang={language} dir={isRtl(language) ? 'rtl' : 'ltr'} className={`${playfair.variable} ${roboto.variable} ${notoArabic.variable}`}>
      <body>{children}</body>
    </html>
  );
}