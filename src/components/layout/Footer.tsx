'use client';

import { useSyncExternalStore } from 'react';
import { ArrowUp, MessageCircle } from 'lucide-react';
import { SITE_CONFIG } from '@/app/config/site';

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getOnlineSnapshot() {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

function getServerOnlineSnapshot() {
  return true;
}

export default function Footer() {
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer
      dir='rtl'
      className='relative mt-12 border-t border-white/[0.08] bg-gradient-to-b from-[#15192a]/90 to-[#101320]/95 backdrop-blur-md overflow-hidden'
    >
      {/* إضاءة علوية ناعمة جداً تفصل الفوتر بهدوء */}
      <div
        aria-hidden='true'
        className='pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/35 to-transparent'
      />

      <div className='max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-3.5 sm:space-y-4'>
        {/* الصف الرئيسي: نبذة + حالة الخدمة + أزرار الدعم والصعود */}
        <div className='flex flex-col sm:flex-row items-center sm:items-start justify-between gap-3.5 text-center sm:text-right'>
          <div className='space-y-1.5 min-w-0'>
            <div className='inline-flex items-center justify-center sm:justify-start gap-2 text-xs sm:text-sm text-slate-100/95 font-semibold'>
              <span className='relative flex h-2.5 w-2.5 shrink-0'>
                <span
                  className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    isOnline
                      ? 'animate-ping bg-emerald-400'
                      : 'animate-ping bg-amber-400'
                  }`}
                />
                <span
                  className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                    isOnline ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
              </span>
              <span>
                {isOnline
                  ? 'تشغيل مستمر 24/7 مع حفظ محلي للطوارئ'
                  : 'أنت غير متصل حالياً • البيانات محفوظة محلياً'}
              </span>
            </div>

            <p className='text-[11px] sm:text-xs text-slate-300/80 leading-relaxed max-w-md mx-auto sm:mx-0'>
              {SITE_CONFIG.name} — منصة محلية تجمع لك عروض المتاجر وخدمات
              السائقين في منطقتك بكل سهولة.
            </p>
          </div>

          <div className='flex items-center justify-center gap-2 shrink-0'>
            <a
              href={`https://wa.me/2${SITE_CONFIG.adminPhone}`}
              target='_blank'
              rel='noopener noreferrer'
              className='inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-400/25 text-emerald-200/95 text-xs font-bold transition active:scale-95 whitespace-nowrap'
            >
              <MessageCircle className='w-3.5 h-3.5 text-emerald-300/90 shrink-0' />
              <span dir='ltr'>Support</span>
            </a>

            <button
              type='button'
              onClick={scrollToTop}
              aria-label='العودة للأعلى'
              title='العودة للأعلى'
              className='inline-flex items-center justify-center p-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.09] text-slate-200/90 transition active:scale-95 cursor-pointer'
            >
              <ArrowUp className='w-3.5 h-3.5' />
            </button>
          </div>
        </div>

        {/* الشريط السفلي: الحقوق 2027 + اسم المطور */}
        <div className='pt-3 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-1.5 sm:gap-2 text-[11px] text-center sm:text-right'>
          <span dir='ltr' className='font-medium text-slate-400/95'>
            © 2027 {SITE_CONFIG.name}
          </span>
          {/* === */}
          {/* === */}
          {/* === */}
          <span
            dir='ltr'
            className='inline-flex items-center gap-1.5 text-slate-400/90'
          >
            Developed by{' '}
            <span className='font-semibold text-teal-200/90'>
              Dev Abdelrahman Ashraf
            </span>
            <a
              href={`https://wa.me/201016605189?text=${encodeURIComponent(
                'السلام عليكم م/ عبدالرحمن، حابب أتواصل معاك بخصوص تطوير موقع',
              )}`}
              target='_blank'
              rel='noopener noreferrer'
              aria-label='تواصل مع المطور عبر واتساب'
              title='تواصل عبر واتساب'
              className='inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-300 transition shrink-0'
            >
              <MessageCircle className='w-3 h-3' />
            </a>
          </span>
          {/* === */}
          {/* === */}
          {/* === */}
        </div>
      </div>
    </footer>
  );
}
