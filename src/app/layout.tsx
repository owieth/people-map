import type { Metadata } from 'next';
import { APP_DESCRIPTION, APP_NAME } from '@/config';
import { mapSans, mapSerif } from './fonts';
import './globals.css';

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_DESCRIPTION,
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${mapSans.variable} ${mapSerif.variable}`}>
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
