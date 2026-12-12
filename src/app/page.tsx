import Link from 'next/link';
import { ArrowLeft, ShieldCheck, PhoneCall, Layers, ArrowRight } from 'lucide-react';
import CollapsibleSection from '@/components/ui/CollapsibleSection';
import { SITE_CONFIG } from './config/site';
import CustomerPhonePrompt from '@/components/auth/CustomerPhonePrompt';
// import QuickReorderBanner from '@/components/home/HomePromosAndAds';
import HomePromosAndAds from '@/components/home/HomePromosAndAds';
// import { SITE_CONFIG } from '@/config/site';

export default function HomePage() {
  return (
    <div className='space-y-6'>
      <CustomerPhonePrompt />
      {/* <QuickReorderBanner /> */}
      {/* <HomePromosAndAds /> */}
      {/* <HomePromosAndAds /> */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}

      {/* الواجهة الرئيسية المركزة بدون زحمة */}
      <section className='relative rounded-3xl glass-panel p-6 sm:p-10 overflow-hidden'>
        <div className='max-w-3xl space-y-5'>
          <span className='inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-200 text-xs sm:text-sm font-semibold'>
            <Layers className='w-4 h-4 text-emerald-400 shrink-0' />
            <span>توصيل الركاب والأمانات وطلبات البيت داخل القرى والمناطق</span>
          </span>

          <h1 className='text-3xl sm:text-4xl md:text-5xl font-extrabold leading-tight text-white text-right'>
            مشوارك أو أمانتك توصل بسرعة وامان مع
            <span className='block mt-2 mr-4 sm:mr-8 md:mr-12 text-4xl sm:text-5xl md:text-6xl font-black tracking-tight bg-gradient-to-r from-purple-400 via-blue-400 to-emerald-400 bg-clip-text text-transparent'>
              وصلني - ناو
            </span>
          </h1>

          <p className='text-sm sm:text-base md:text-lg text-slate-300 leading-relaxed sm:leading-8 max-w-2xl'>
            تسعير واضح حسب القرية مع{' '}
            <span className='text-white font-semibold'>إمكانية التفاوض</span>،
            متابعة لحظية للطلب، وأمان عالٍ لكلا الطرفين مع إمكانية مشاركة الرحلة
            مع{' '}
            <span className='text-emerald-300 font-semibold'>
              الأهل والطوارئ
            </span>
            .
          </p>
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          <div className='flex flex-wrap items-center gap-3.5 pt-2'>
            <Link
              href='/order/new'
              className='group px-6 py-3.5 rounded-2xl font-bold text-white bg-gradient-to-r from-purple-600 via-blue-600 to-emerald-600 hover:opacity-95 transition-all active:scale-95 flex items-center gap-2'
            >
              <ArrowRight className='w-5 h-5 transition-transform duration-300 group-hover:translate-x-1.5 animate-[pulse_1s_ease-in-out_infinite]' />
              <span>اطلب الآن</span>
            </Link>

            <Link
              href='/driver'
              className='px-5 py-3.5 rounded-2xl font-bold text-slate-100 bg-white/10 hover:bg-white/15 border border-white/15 transition-all active:scale-95'
            >
              بوابة السائق
            </Link>
          </div>
        </div>
      </section>
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* أقسام قابلة للفتح والطي لعدم تكديس العناصر في الصفحة */}
      <CollapsibleSection
        title='كيف يعمل النظام وأهم ضوابط الأمان؟'
        subtitle='اضغط للفتح وقراءة الضوابط الأساسية للعميل والسائق'
        badgeText='Guide'
        accentColor='blue'
      >
        <ul className='space-y-2.5 text-sm text-slate-200 leading-relaxed list-disc pr-5'>
          <li>
            <strong>مراجعة السائقين:</strong> لا يتم تفعيل أي سائق إلا بعد
            مراجعة بياناته ومطابقة صورته من قِبل الإدارة.
          </li>
          <li>
            <strong>كود أمان الأمانات:</strong> عند إرسال أمانة أو طلب، يُستخدم
            كود تحقق من 4 أرقام لتأكيد التسليم.
          </li>
          <li>
            <strong>إدارة مرنة للقرى:</strong> لكل قرية إعداداتها الخاصة، وقسائم
            ومكافآت قابلة للتعديل أو الإيقاف الفوري من لوحة الأدمن.
          </li>
        </ul>
      </CollapsibleSection>
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}

      <CollapsibleSection
        title='دليل الطوارئ السريع (يعمل دون اتصال)'
        subtitle='أرقام اتصال مباشر للطوارئ والدعم في حال ضعف الشبكة'
        badgeText='Emergency'
        accentColor='red'
      >
        <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-rose-500/10 border border-rose-400/25'>
          <div className='space-y-1'>
            <div className='flex items-center gap-2 font-bold text-white'>
              <ShieldCheck className='w-4 h-4 text-rose-400' />
              <span>إدارة التشغيل والطوارئ</span>
            </div>
            <p className='text-xs text-slate-300'>
              اتصال مباشر في الحالات الطارئة أو ضعف الإنترنت
            </p>
          </div>
          <a
            href={`tel:${SITE_CONFIG.adminPhone}`}
            dir='ltr'
            className='px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors'
          >
            <PhoneCall className='w-4 h-4' />
            <span>{SITE_CONFIG.adminPhone}</span>
          </a>
        </div>
      </CollapsibleSection>
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
      {/* ================================ */}
    </div>
  );
}
