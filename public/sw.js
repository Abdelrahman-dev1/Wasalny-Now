// ملف Service Worker الخاص بمنصة وصلني ناو (PWA)
// استراتيجية العمل: Network-First للصفحات والطلبات، مع fallback للكاش وصفحة أوفلاين عربية

const CACHE_NAME = 'wasalny-now-v2';
const OFFLINE_URL = '/offline.html';

const STATIC_ASSETS = [
  '/',
  OFFLINE_URL,
  '/ads',
  '/order/new',
  '/track',
  '/driver',
  '/leaderboard',
  '/login',
  '/manifest.json',
  '/ICON-WASALNY.ico',
  '/ICON-WASALNY-2.jpg',
];

// تثبيت الـ Service Worker وتخزين الملفات الأساسية
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => undefined),
  );
  self.skipWaiting();
});

// تفعيل النسخة الجديدة وحذف الكاش القديم
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      ),
  );
  self.clients.claim();
});

// اعتراض الطلبات وإدارة الكاش بشكل آمن
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // تجاهل الطلبات الخارجية ومسارات الـ API والمصادقة ولوحة التحكم
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/auth/')) return;
  if (url.pathname.startsWith('/admin')) return;
  if (url.pathname.startsWith('/_next/webpack-hmr')) return;

  const isNavigation = event.request.mode === 'navigate';

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // تخزين الاستجابات الناجحة من نفس النطاق فقط
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(event.request, clone))
            .catch(() => undefined);
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;

        if (isNavigation) {
          return (
            (await caches.match(OFFLINE_URL)) ||
            (await caches.match('/')) ||
            new Response('لا يوجد اتصال بالإنترنت حاليًا — وصلني ناو', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        }

        return new Response('', { status: 504, statusText: 'Offline' });
      }),
  );
});

// دعم التحديث الفوري عند الطلب من الواجهة
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
