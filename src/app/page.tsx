import { ShieldCheck, PhoneCall, Layers } from 'lucide-react';
import CollapsibleSection from '@/components/ui/CollapsibleSection';
import { SITE_CONFIG } from './config/site';
import CustomerPhonePrompt from '@/components/auth/CustomerPhonePrompt';
import { HomeActionButtons } from '@/components/home/HomeActionButtons';
import UnifiedAdBanner from '@/components/ads/UnifiedAdBanner';

export default function HomePage() {
  return (
    <div className='space-y-6'>
      <CustomerPhonePrompt />
      {/* الواجهة الرئيسية المركزة بدون زحمة */}
      <section className='relative rounded-3xl glass-panel p-6 sm:p-10 overflow-hidden space-y-6'>
        {/* بانر إعلانات ورعاة الصفحة الأساسية */}
        <UnifiedAdBanner placement='home' maxItems={10} />

        <div className='max-w-3xl space-y-5'>
          <span className='inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-200 text-xs sm:text-sm font-semibold'>
            <Layers className='w-4 h-4 text-emerald-400 shrink-0 motion-safe:animate-pulse' />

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

          {/* أزرار اطلب الآن وبوابة السائق مع الحماية الفعلية ضد الحظر */}
          <HomeActionButtons />
        </div>
      </section>
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}

      {/* أقسام قابلة للفتح والطي (قسم للعملاء + قسم للسائقين وأصحاب المحلات) */}
      <div className='space-y-2.5'>
        {/* 1. دليل وضوابط العملاء */}
        <CollapsibleSection
          title='دليل وضوابط العملاء'
          subtitle='كود إنهاء الرحلة، متوسط أسعار القرية، والتفاوض على السعر'
          badgeText='Clients'
          accentColor='blue'
        >
          <ul className='space-y-2.5 text-sm text-slate-200 leading-relaxed list-disc pr-5'>
            <li>
              <strong>كود إنهاء الرحلة (4 أرقام):</strong> بعد قبول الطلب — سواء
              كان توصيل ركاب أو طلبات بيت أو أمانة — احفظ كود التحقق وأعطه
              للسائق عند التسليم أو الوصول لإنهاء الرحلة.
            </li>
            <li>
              <strong>متوسط أسعار القرية:</strong> تحدد الإدارة حداً أدنى وأعلى
              للسعر، ويظهر لك سعر ترشيحي تلقائي محسوب من متوسط رحلات القرية
              اليومي.
            </li>
            <li>
              <strong>التفاوض وتعديل السعر:</strong> يمكنك رفع السعر إذا لم
              يُقبل طلبك أو متابعة عروض السائقين واختيار الأنسب لك، مع بقاء
              الطلب مفتوحاً لأي سائق للقبول بالسعر الأصلي قبل التفاوض.
            </li>
          </ul>
        </CollapsibleSection>

        {/* 2. دليل السائقين وأصحاب المحلات */}
        <CollapsibleSection
          title='دليل السائقين وأصحاب المحلات'
          subtitle='ضوابط التحقق والأمان، وعرض إعلانات المحلات أمام أهل القرية'
          badgeText='Partners'
          accentColor='emerald'
        >
          <ul className='space-y-2.5 text-sm text-slate-200 leading-relaxed list-disc pr-5'>
            <li>
              <strong>التحقق والأمان (للسائقين):</strong> لا يتم تفعيل أي سائق
              إلا بعد مراجعة بياناته ومطابقة صورته من قِبل الإدارة، ولا يمكن
              للسائق إنهاء أي رحلة إلا بعد استلام كود التحقق (4 أرقام) من
              العميل.
            </li>
            <li>
              <strong>وصول مباشر لعملاء منطقتك (للمحلات):</strong> اعرض منتجاتك
              وعروضك وخصوماتك بوضوح وطرق مميزة أمام سكان القرية مع تواصل مباشر
              عبر واتساب أو الاتصال.
            </li>
          </ul>
        </CollapsibleSection>
      </div>

      {/* ================= */}

      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* <CollapsibleSection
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
      </CollapsibleSection> */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
    </div>
  );
}
