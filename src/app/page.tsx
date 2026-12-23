import { ShieldCheck, PhoneCall, Layers } from 'lucide-react';
import CollapsibleSection from '@/components/ui/CollapsibleSection';
import CustomerPhonePrompt from '@/components/auth/CustomerPhonePrompt';
import { HomeActionButtons } from '@/components/home/HomeActionButtons';
import UnifiedAdBanner from '@/components/ads/UnifiedAdBanner';
import { Suspense } from 'react';
export default function HomePage() {
  return (
    <div className='space-y-6'>
      <Suspense fallback={null}>
        <CustomerPhonePrompt />
      </Suspense>
      {/* الواجهة الرئيسية المركزة بدون زحمة */}
      <section className='relative rounded-3xl glass-panel p-6 sm:p-10 overflow-hidden space-y-6'>
        {/* بانر إعلانات ورعاة الصفحة الأساسية */}
        <UnifiedAdBanner placement='home' maxItems={10} />
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        <div className='max-w-3xl space-y-3.5 sm:space-y-5 min-w-0'>
          <span className='inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-200 text-[11px] sm:text-sm font-semibold max-w-full whitespace-nowrap overflow-hidden'>
            <Layers className='w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400 shrink-0 motion-safe:animate-pulse' />

            <span className='truncate'>
              خدمتك الأولى داخل القرى والمناطق المجاورة
            </span>
          </span>
          <h1 className='text-2xl sm:text-3xl md:text-4xl font-extrabold leading-snug text-white text-right'>
            مشوارك، طلبات بيتك، وأماناتك
            <span className='block mt-0.5 sm:mt-1 text-lg sm:text-2xl md:text-3xl font-bold text-slate-200'>
              توصل بسرعة وأمان مع
            </span>
            {/* === */}
            {/* === */}
            {/* === */}
            <span className='inline-block mt-1 sm:mt-1.5 mr-2 sm:mr-7 md:mr-11 py-1.5 text-3xl sm:text-4xl md:text-5xl font-black leading-[1.45] text-[#FBBF24]'>
              وصلني ناو
            </span>
            {/* === */}
            {/* === */}
            {/* === */}
          </h1>

          <p className='text-[12.5px] sm:text-sm md:text-base text-slate-300/90 leading-relaxed sm:leading-7 max-w-xl text-right'>
            تسعير واضح حسب القرية مع{' '}
            <span className='text-sky-200 font-semibold'>إمكانية التفاوض</span>،
            ومتابعة لحظية للطلب، وأمان كامل للطرفين مع مشاركة الرحلة مع{' '}
            <span className='text-emerald-300 font-semibold'>
              الأهل والطوارئ
            </span>
            .
          </p>
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* أزرار اطلب الآن وبوابة السائق مع الحماية الفعلية ضد الحظر */}
          <HomeActionButtons />
        </div>
        {/* ================= */}
        {/* ================= */}
        {/* ================= */}
        {/* ================= */}
        {/* ================= */}
      </section>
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
          <ul className='space-y-2.5 list-disc pr-4 sm:pr-5'>
            <li>
              <strong>كود إنهاء الرحلة (4 أرقام):</strong> يظهر بعد قبول الطلب —
              سواء كان توصيل ركاب أو طلبات بيت أو أمانة — احفظ كود التحقق وأعطه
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
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* ============== */}
        {/* 2. دليل السائقين وأصحاب المحلات */}
        <CollapsibleSection
          title='دليل السائقين وأصحاب المحلات'
          subtitle='ضوابط التحقق والأمان، وعرض إعلانات المحلات أمام أهل القرية'
          badgeText='Partners'
          accentColor='emerald'
        >
          <ul className='space-y-2.5 list-disc pr-4 sm:pr-5'>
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
