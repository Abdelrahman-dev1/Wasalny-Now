import type { Metadata } from 'next';
import { Cairo, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import { SITE_CONFIG } from './config/site';
import { GlobalBanGuard } from '@/components/auth/GlobalBanGuard';
import { Suspense } from 'react';

const cairo = Cairo({
  subsets: ['arabic'],
  weight: ['400', '600', '700', '800'],
  variable: '--font-cairo',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
  preload: false,
});


export const metadata: Metadata = {
  title: `${SITE_CONFIG.name} | للتوصيل والنقل الذكي`,
  description: 'منصة التوصيل المحلية للقرى والمناطق بسرعة وأمان وتنظيم واضح.',
  manifest: '/manifest.json',
  icons: {
    icon: 'data:,',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang='ar'
      dir='rtl'
      className={`${cairo.variable} ${jakarta.variable}`}
      suppressHydrationWarning
    >
      <body className='antialiased flex flex-col min-h-screen selection:bg-purple-500/30 selection:text-white'>
        <Suspense fallback={null}>
          <Navbar />
        </Suspense>
        <main className='flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-3 pb-6 sm:pt-4 sm:pb-8'>
          <GlobalBanGuard>{children}</GlobalBanGuard>
        </main>
        <Footer />
      </body>
    </html>
  );
}
