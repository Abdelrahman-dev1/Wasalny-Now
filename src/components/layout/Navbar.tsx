'use client';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Navigation,
  ShieldCheck,
  Truck,
  UserCircle2,
  LogOut,
  UserCheck,
  SlidersHorizontal,
  ChevronDown,
  Route,
  Megaphone,
  LogIn,
  CircleUserRound,
  ArrowRightToLine,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { SITE_CONFIG } from '@/app/config/site';

type SessionRole = 'admin' | 'driver' | 'customer' | null;

interface NavUserState {
  email: string;
  fullName: string;
  phone: string | null;
  role: SessionRole;
}

type SupabaseBrowserClient = ReturnType<typeof createClient>;

export default function Navbar() {
  const router = useRouter();
  const pathname = usePathname() ?? '';
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const [navUser, setNavUser] = useState<NavUserState | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    let supabase: SupabaseBrowserClient | null = null;

    try {
      supabase = createClient();
    } catch {
      queueMicrotask(() => {
        if (mounted) {
          setNavUser(null);
          setLoadingAuth(false);
        }
      });
      return () => {
        mounted = false;
      };
    }

    const client = supabase;

    async function syncUser() {
      try {
        const {
          data: { user },
        } = await client.auth.getUser();

        if (!mounted) return;

        if (!user || !user.email) {
          setNavUser(null);
          setProfileOpen(false);
          return;
        }

        const email = user.email.toLowerCase();
        const { data: profileRow } = await client
          .from('profiles')
          .select('full_name, phone, role')
          .eq('id', user.id)
          .maybeSingle();

        const hasValidPhone = (val: string | null | undefined) =>
          (val || '').replace(/\D/g, '').length >= 8;

        const normalizedPhone = hasValidPhone(profileRow?.phone)
          ? profileRow!.phone!.trim()
          : null;

        if (!mounted) return;

        const resolvedName: string =
          profileRow?.full_name ||
          (user.user_metadata?.full_name as string | undefined) ||
          email.split('@')[0];
        // ====
        // ====
        // ====
        // ====
        // ====
        // ====
        // ====
        // ====
        // ====
        if (profileRow?.role === 'admin') {
          if (!mounted) return;
          setNavUser({
            email,
            fullName: resolvedName,
            phone: normalizedPhone,
            role: 'admin',
          });
          return;
        }

        const { data: driverRow } = await client
          .from('drivers')
          .select('id')
          .eq('user_id', user.id)
          .maybeSingle();

        if (!mounted) return;

        const resolvedRole =
          driverRow || profileRow?.role === 'driver' ? 'driver' : 'customer';

        setNavUser({
          email,
          fullName: resolvedName,
          phone: normalizedPhone,
          role: resolvedRole,
        });
      } finally {
        if (mounted) {
          setLoadingAuth(false);
        }
      }
    }

    void syncUser();
// ===
// ===
// ===
// ===
// ===
// ===
// ===
// ===
// ===
// ===
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange(() => {
      void syncUser();
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!profileOpen) return;

    function handleOutsideClick(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setProfileOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setProfileOpen(false);
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [profileOpen]);

  async function handleLogout() {
    try {
      const supabase: SupabaseBrowserClient = createClient();
      await supabase.auth.signOut();
      setNavUser(null);
      setProfileOpen(false);
      router.refresh();
      router.push('/');
    } catch {
      // تجاهل
    }
  }

  const badgeStyle: Record<Exclude<SessionRole, null>, string> = {
    admin: 'bg-purple-500/18 text-purple-200 border-purple-400/35',
    driver: 'bg-emerald-500/18 text-emerald-200 border-emerald-400/35',
    customer: 'bg-sky-500/18 text-sky-200 border-sky-400/35',
  };

  const isAdsActive = pathname.startsWith('/ads');
  const isTrackActive = pathname.startsWith('/track');
  const isDriverActive = pathname.startsWith('/driver');
  const isAdminActive = pathname.startsWith('/admin');
  const isLoginActive = pathname.startsWith('/login');

  return (
    <header className='sticky top-0 z-40 glass-panel border-b border-slate-400/15'>
      <div
        dir='ltr'
        className='max-w-6xl mx-auto px-2.5 sm:px-6 h-15 sm:h-16 flex items-center justify-between gap-1.5 sm:gap-4 min-w-0'
      >
        {/* 1. الأيقونة + اسم التطبيق */}
        <Link
          href='/'
          className='flex items-center gap-1.5 sm:gap-2.5 group shrink-0 min-w-0'
          aria-label={SITE_CONFIG.name}
        >
          <div className='w-8 h-8 sm:w-10 sm:h-10 rounded-xl overflow-hidden shadow-md transition-transform duration-200 group-hover:scale-105 bg-slate-800/50 flex items-center justify-center'>
            <Image
              src='/logo.webp' // غير الاسم حسب اسم الصورة اللي هتحطها في مجلد public
              alt={SITE_CONFIG.name}
              width={40}
              height={40}
              className='w-full h-full object-cover'
              priority // عشان اللوجو يحمل فوراً من غير تأخير
            />
          </div>
          <span className='text-xs sm:text-lg font-extrabold tracking-tight bg-gradient-to-r from-slate-100 via-sky-100 to-purple-200 bg-clip-text text-transparent whitespace-nowrap'>
            {SITE_CONFIG.name}
          </span>
        </Link>

        {/* 2. الروابط الأساسية مع تمييز واضح للعنصر النشط */}
        <nav
          aria-label='التنقل الرئيسي'
          className='flex items-center gap-1 sm:gap-1.5 shrink-0'
        >
          <Link
            href='/ads'
            title='الإعلانات والعروض'
            aria-label='الإعلانات والعروض'
            aria-current={isAdsActive ? 'page' : undefined}
            className={`group p-2 sm:px-3 sm:py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 border ${
              isAdsActive
                ? 'bg-amber-500/25 text-amber-100 border-amber-300/60 ring-1 ring-amber-300/40 shadow-sm shadow-amber-950/50'
                : 'text-amber-200/85 hover:text-amber-100 bg-amber-500/10 hover:bg-amber-500/18 border-amber-400/20 hover:border-amber-400/40'
            }`}
          >
            <Megaphone
              className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                isAdsActive
                  ? 'text-amber-200 scale-110'
                  : 'text-amber-300/90 group-hover:-rotate-12 group-hover:scale-110'
              }`}
            />
            <span className='hidden md:inline whitespace-nowrap'>Ads</span>
          </Link>

          <Link
            href='/track'
            title='بروفايل'
            aria-label='بروفايل'
            aria-current={isTrackActive ? 'page' : undefined}
            className={`p-2 sm:px-3 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 border ${
              isTrackActive
                ? 'bg-sky-500/25 text-sky-100 border-sky-300/60 ring-1 ring-sky-300/40 shadow-sm shadow-sky-950/50'
                : 'text-slate-300/90 hover:text-slate-100 bg-transparent hover:bg-white/[0.07] border-transparent hover:border-white/10'
            }`}
          >
            <UserCircle2
              className={`w-4 h-4 shrink-0 transition-transform ${
                isTrackActive ? 'text-sky-200 scale-110' : 'text-sky-400/90'
              }`}
            />
            <span className='hidden md:inline whitespace-nowrap'>Profile</span>
          </Link>

          <Link
            href='/driver'
            title='السائقون'
            aria-label='السائقون'
            aria-current={isDriverActive ? 'page' : undefined}
            className={`p-2 sm:px-3 sm:py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 border ${
              isDriverActive
                ? 'bg-emerald-500/25 text-emerald-100 border-emerald-300/60 ring-1 ring-emerald-300/40 shadow-sm shadow-emerald-950/50'
                : 'text-slate-300/90 hover:text-slate-100 bg-transparent hover:bg-white/[0.07] border-transparent hover:border-white/10'
            }`}
          >
            <Truck
              className={`w-4 h-4 shrink-0 transition-transform ${
                isDriverActive
                  ? 'text-emerald-200 scale-110'
                  : 'text-emerald-400/90'
              }`}
            />
            <span className='hidden md:inline whitespace-nowrap'>Drivers</span>
          </Link>
        </nav>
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
        {/* ================= */}
        {/* ================= */}
        {/* ================= */}
        {/* 3. الجزء المتغير (Admin Dev + بروفايل المستخدم / دخول) */}
        <div
          ref={menuContainerRef}
          className='flex items-center gap-1 sm:gap-2 relative shrink-0'
        >
          {!loadingAuth && navUser?.role === 'admin' && (
            <Link
              href='/admin'
              title='Admin Dev'
              aria-label='Admin Dev'
              aria-current={isAdminActive ? 'page' : undefined}
              className={`p-2 sm:px-3 sm:py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border ${
                isAdminActive
                  ? 'bg-purple-500/28 text-purple-100 border-purple-300/60 ring-1 ring-purple-300/40 shadow-sm shadow-purple-950/50'
                  : 'text-purple-200/90 hover:text-purple-100 bg-purple-500/12 hover:bg-purple-500/22 border-purple-400/25'
              }`}
            >
              <SlidersHorizontal
                className={`w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0 ${
                  isAdminActive ? 'text-purple-200 scale-110' : ''
                }`}
              />
              <span className='hidden lg:inline whitespace-nowrap'>
                Admin Dev
              </span>
            </Link>
          )}

          {loadingAuth ? (
            <div className='w-8 h-8 sm:w-28 sm:h-9 rounded-xl bg-white/10 animate-pulse border border-white/10' />
          ) : navUser && navUser.role ? (
            <>
              <button
                type='button'
                onClick={() => setProfileOpen((prev) => !prev)}
                title={`${navUser.fullName} (${navUser.role})`}
                aria-label='حساب المستخدم'
                aria-expanded={profileOpen}
                className={`flex items-center gap-1 sm:gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  profileOpen || isTrackActive
                    ? 'bg-white/15 border-sky-300/45 text-slate-100 ring-1 ring-sky-300/25'
                    : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/15 text-slate-100/95'
                }`}
              >
                <UserCheck className='w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-300/95 shrink-0' />
                <span className='hidden sm:inline max-w-[110px] md:max-w-[150px] truncate'>
                  {navUser.fullName.trim().split(/\s+/)[0]}
                </span>

                <span
                  className={`hidden md:inline-block px-2 py-0.5 rounded-md border text-[10px] uppercase tracking-wide ${badgeStyle[navUser.role]}`}
                >
                  {navUser.role}
                </span>
                <ChevronDown
                  className={`hidden sm:block w-3.5 h-3.5 text-slate-300 transition-transform duration-150 ${
                    profileOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {profileOpen ? (
                <div
                  dir='ltr'
                  className='fixed sm:absolute right-2.5 sm:right-0 top-14 sm:top-12 w-[calc(100vw-1.25rem)] max-w-[270px] sm:w-72 rounded-xl sm:rounded-2xl border border-slate-700/80 bg-slate-950/95 backdrop-blur-md p-3 sm:p-4 space-y-2.5 sm:space-y-3.5 z-50 shadow-2xl text-[11px] sm:text-xs text-left'
                >
                  {/* Header: Name, Role Badge & Email */}
                  <div className='border-b border-slate-800 pb-2 sm:pb-3 space-y-1'>
                    <div className='flex items-center justify-between gap-1.5'>
                      <p className='font-bold text-slate-100 text-xs sm:text-sm truncate'>
                        {navUser.fullName}
                      </p>
                      <span
                        className={`px-1.5 sm:px-2 py-0.5 rounded-md border text-[9px] sm:text-[10px] uppercase font-bold tracking-wider shrink-0 ${badgeStyle[navUser.role]}`}
                      >
                        {navUser.role}
                      </span>
                    </div>
                    <p className='text-slate-400 truncate text-[10px] sm:text-[11px]'>
                      {navUser.email}
                    </p>
                  </div>

                  {/* Account Details */}
                  <div className='space-y-1.5 sm:space-y-2 text-slate-200'>
                    <div className='flex items-center justify-between gap-2 rounded-lg bg-slate-900/90 px-2.5 py-1.5 border border-slate-800'>
                      <span className='text-slate-400 text-[10px] sm:text-xs'>
                        Role
                      </span>
                      <span className='font-semibold text-emerald-300/95 uppercase tracking-wide text-[10px] sm:text-[11px]'>
                        {navUser.role}
                      </span>
                    </div>
                    {/* ======= */}
                    {/* ======= */}
                    {/* ======= */}
                    {/* ======= */}
                    {/* ======= */}
                    {/* ======= */}
                    {/* ======= */}
                    {/* ======= */}
                    <div className='flex items-center justify-between gap-2 rounded-lg bg-slate-900/90 px-2.5 py-1.5 border border-slate-800'>
                      <span className='text-slate-400 text-[10px] sm:text-xs'>
                        Phone
                      </span>
                      {navUser.phone ? (
                        <span className='font-medium text-slate-200 truncate text-[10px] sm:text-[11px]'>
                          {navUser.phone}
                        </span>
                      ) : navUser.role === 'admin' ? (
                        <span className='font-medium text-slate-400 truncate text-[10px] sm:text-[11px]'>
                          Admin
                        </span>
                      ) : (
                        <a
                          href='/login?step=complete-phone&phone_required=1'
                          className='font-medium text-amber-400 hover:underline truncate text-[10px] sm:text-[11px]'
                        >
                          Required — Complete now
                        </a>
                      )}
                    </div>
                    {/* ======= */}
                    {/* ======= */}
                    {/* ======= */}
                    {/* ======= */}
                    {/* ======= */}
                    {/* ======= */}
                    {/* ======= */}
                  </div>

                  {/* Actions: Profile & Logout */}
                  <div className='pt-2 sm:pt-2.5 border-t border-slate-800 flex items-center gap-1.5 sm:gap-2'>
                    <Link
                      href='/track'
                      onClick={() => setProfileOpen(false)}
                      className='flex-1 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg sm:rounded-xl bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/35 text-sky-200 font-semibold inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-colors text-[11px] sm:text-xs'
                    >
                      <Route className='w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-300 shrink-0' />
                      <span>Profile</span>
                    </Link>

                    <button
                      type='button'
                      onClick={() => void handleLogout()}
                      className='px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg sm:rounded-xl bg-rose-500/18 hover:bg-rose-500/28 border border-rose-400/35 text-rose-200 font-semibold inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer text-[11px] sm:text-xs'
                    >
                      <LogOut className='w-3 h-3 sm:w-3.5 sm:h-3.5 text-rose-300 shrink-0' />
                      <span>Logout</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <Link
              href='/login'
              title='تسجيل الدخول'
              aria-label='تسجيل الدخول'
              aria-current={isLoginActive ? 'page' : undefined}
              className={`p-2 sm:px-4 sm:py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-50 transition-all active:scale-95 flex items-center gap-1.5 border ${
                isLoginActive
                  ? 'bg-gradient-to-r from-purple-500 to-sky-500 border-sky-200/60 ring-1 ring-sky-200/40'
                  : 'bg-gradient-to-r from-purple-600/90 to-sky-600/90 hover:from-purple-500 hover:to-sky-500 border-transparent'
              }`}
            >
              {/* <ShieldCheck className='w-4 h-4 shrink-0' /> */}
              <LogIn className='w-4 h-4 shrink-0' />
              {/* <CircleUserRound className='w-4 h-4 shrink-0' /> */}
              {/* <UserCheck className='w-4 h-4 shrink-0' /> */}
              {/* <ArrowRightToLine className='w-4 h-4 shrink-0' /> */}
              <span className='hidden sm:inline'>Login</span>
            </Link>
          )}
        </div>
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
      </div>
    </header>
  );
}
