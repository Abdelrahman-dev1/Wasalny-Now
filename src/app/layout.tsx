import type { Metadata, Viewport } from 'next';
import { Cairo, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import { GlobalBanGuard } from '@/components/auth/GlobalBanGuard';
import { Suspense } from 'react';
import { ServiceWorkerRegister } from '@/components/pwa/ServiceWorkerRegister';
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

const siteTitle = 'وصلني ناو | للتوصيل والنقل الذكي';
const siteDescription =
  'عروض وخصومات محلات القرية والمناطق المجاورة بسرعة وأمان وتنظيم فوري.';

export const viewport: Viewport = {
  themeColor: '#1c2135',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || 'https://wasalny-now.vercel.app',
  ),

  title: {
    default: siteTitle,
    template: '%s | وصلني ناو',
  },
  description: siteDescription,
  applicationName: 'وصلني ناو',
  keywords: [
    'وصلني ناو',
    'توصيل محلي',
    'نقل ذكي',
    'عروض المحلات',
    'خصومات القرية',
    'توصيل طلبات',
    'توصيل سريع',
    'مشاوير القرى',
    'توصيل للمنازل',
    'عروض اليوم',
    'خصومات محلية',
    'تكاتك وموتوسيكلات',
    'توصيل طرود',
    'أقرب محلات',
    'تتبع فوري',
    'توصيل آمن',
    'توكتوك للقرى',
    'توكتوك للقرية',
    'وصلنى ناو',
    'وصلني',
    'توصيل للقرى',
    'توصيل في القرية',
  ],
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/ICON-WASALNY.ico', sizes: 'any', type: 'image/x-icon' },
      { url: '/ICON-WASALNY-2.jpg', sizes: '512x512', type: 'image/jpeg' },
    ],
    shortcut: '/ICON-WASALNY.ico',
    apple: [
      { url: '/ICON-WASALNY-2.jpg', sizes: '512x512', type: 'image/jpeg' },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'وصلني ناو',
  },
  openGraph: {
    type: 'website',
    locale: 'ar_EG',
    siteName: 'وصلني ناو',
    title: siteTitle,
    description: siteDescription,
    images: [
      {
        url: '/ICON-WASALNY-2.jpg',
        width: 512,
        height: 512,
        alt: 'شعار وصلني ناو',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: siteTitle,
    description: siteDescription,
    images: ['/ICON-WASALNY-2.jpg'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
    },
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
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
