import AdsDirectoryBoard from '@/components/ads/AdsDirectoryBoard';

export const metadata = {
  title: 'صفحة الإعلانات والعروض | وصلني ناو',
  description:
    'استكشف أحدث الإعلانات والرعاة والعروض الفورية مع البحث الذكي، الفلاتر، المفضلة، والتواصل المباشر عبر وصلني ناو.',
};

export default function AdsPage() {
  return (
    <main className='min-h-screen bg-[#07090e] text-slate-100 selection:bg-emerald-500/30 selection:text-emerald-200'>
      <div className='fixed inset-0 pointer-events-none overflow-hidden'>
        <div className='absolute -top-24 right-1/4 w-96 h-96 rounded-full bg-emerald-500/10 blur-3xl' />
        <div className='absolute bottom-0 left-1/4 w-96 h-96 rounded-full bg-sky-500/10 blur-3xl' />
      </div>

      <div className='relative z-10'>
        <AdsDirectoryBoard
          pageTitle='صفحة الإعلانات والعروض'
          defaultPlacementFilter='all'
          pageSize={6}
        />
      </div>
    </main>
  );
}
