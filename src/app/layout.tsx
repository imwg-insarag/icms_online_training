import type { Metadata } from 'next';
import { Playfair_Display, Roboto } from 'next/font/google';
import './globals.css';
import { getCurrentLanguage } from '@/lib/i18n/language';

const playfair = Playfair_Display({
  subsets: ['latin', 'latin-ext', 'cyrillic'],
  weight: ['400', '700'],
  variable: '--font-playfair',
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
    <html lang={language} className={`${playfair.variable} ${roboto.variable}`}>
      <body>{children}</body>
    </html>
  );
}