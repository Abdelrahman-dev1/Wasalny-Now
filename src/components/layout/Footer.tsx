// import { SITE_CONFIG } from '@/config/site';

import { SITE_CONFIG } from "@/app/config/site";

export default function Footer() {
  return (
    <footer className='border-t border-slate-400/15 bg-[#171b2d]/85 mt-12'>
      <div className='max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-300'>
        <div className='flex items-center gap-2'>
          <span className='w-2.5 h-2.5 rounded-full bg-emerald-400' />
          <span>تشغيل مستمر 24/7 مع حفظ محلي للطوارئ</span>
        </div>

        <div className='flex items-center gap-4'>
          <a
            href={`https://wa.me/2${SITE_CONFIG.adminPhone}`}
            target='_blank'
            rel='noopener noreferrer'
            className='text-blue-300 hover:text-white transition-colors font-semibold'
          >
            Support
          </a>
          <span className='text-slate-500'>|</span>
          <span dir='ltr' className='font-semibold text-slate-400'>
            © {new Date().getFullYear()} {SITE_CONFIG.name}
          </span>
        </div>
      </div>
    </footer>
  );
}
