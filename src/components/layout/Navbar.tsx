'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Navigation,
  ShieldCheck,
  Truck,
  UserCircle2,
  LogOut,
  UserCheck,
  SlidersHorizontal,
  ChevronDown,
  Home,
  Route,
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

export default function Navbar() {
  const router = useRouter();
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const [navUser, setNavUser] = useState<NavUserState | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    let supabase;
    try {
      supabase = createClient();
    } catch {
      setLoadingAuth(false);
      return;
    }

    async function syncUser() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!mounted) return;

        if (!user || !user.email) {
          setNavUser(null);
          setProfileOpen(false);
          setLoadingAuth(false);
          return;
        }

        const email = user.email.toLowerCase();
        const { data: profileRow } = await supabase
          .from('profiles')
          .select('full_name, phone, role')
          .eq('id', user.id)
          .maybeSingle();

        if (!mounted) return;

        const resolvedName =
          profileRow?.full_name ||
          (user.user_metadata?.full_name as string | undefined) ||
          email.split('@')[0];

        if (email === SITE_CONFIG.adminEmail.toLowerCase()) {
          setNavUser({
            email,
            fullName: resolvedName,
            phone: profileRow?.phone || null,
            role: 'admin',
          });
          setLoadingAuth(false);
          return;
        }

        const { data: driverRow } = await supabase
          .from('drivers')
          .select('id')
          .eq('user_id', user.id)
          .maybeSingle();

        if (!mounted) return;

        setNavUser({
          email,
          fullName: resolvedName,
          phone: profileRow?.phone || null,
          role: driverRow ? 'driver' : 'customer',
        });
      } finally {
        if (mounted) {
          setLoadingAuth(false);
        }
      }
    }

    syncUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      syncUser();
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
      const supabase = createClient();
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
    admin: 'bg-purple-500/20 text-purple-200 border-purple-400/35',
    driver: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35',
    customer: 'bg-blue-500/20 text-blue-200 border-blue-400/35',
  };

  return (
    <header className='sticky top-0 z-40 glass-panel border-b border-slate-400/15'>
      <div
        dir='ltr'
        className='max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4'
      >
        {/* 1. الأيقونة + اسم التطبيق من الشمال */}
        <Link
          href='/'
          className='flex items-center gap-2 sm:gap-2.5 group shrink-0'
          aria-label={SITE_CONFIG.name}
        >
          <div className='w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-purple-600 via-blue-600 to-emerald-500 flex items-center justify-center shadow-md transition-transform duration-200 group-hover:scale-105'>
            <Navigation className='w-5 h-5 text-white' />
          </div>
          <span className='text-sm sm:text-lg font-extrabold tracking-tight bg-gradient-to-r from-white via-blue-100 to-purple-200 bg-clip-text text-transparent whitespace-nowrap'>
            {SITE_CONFIG.name}
          </span>
        </Link>

        {/* 2. الروابط الأساسية: في الفون أيقونات فقط، وفي الشاشات الأكبر أيقونة + نص */}
        <nav className='flex items-center gap-1 sm:gap-1.5 shrink-0'>
          {/* <Link
            href='/'
            title='الرئيسية'
            aria-label='الرئيسية'
            className='p-2 sm:px-3 sm:py-2 rounded-xl text-sm font-semibold text-slate-200 hover:text-white hover:bg-white/10 transition-colors flex items-center gap-1.5'
          >
            <Home className='w-4 h-4 text-slate-300 shrink-0' />
            <span className='hidden md:inline'>Home</span>
          </Link> */}

          <Link
            href='/track'
            title='بروفايل'
            aria-label='بروفايل'
            className='p-2 sm:px-3 sm:py-2 rounded-xl text-sm font-semibold text-slate-200 hover:text-white hover:bg-white/10 transition-colors flex items-center gap-1.5'
          >
            <UserCircle2 className='w-4 h-4 text-blue-400 shrink-0' />
            <span className='hidden md:inline'>Profile</span>
          </Link>

          <Link
            href='/driver'
            title='السائقون'
            aria-label='السائقون'
            className='p-2 sm:px-3 sm:py-2 rounded-xl text-sm font-semibold text-slate-200 hover:text-white hover:bg-white/10 transition-colors flex items-center gap-1.5'
          >
            <Truck className='w-4 h-4 text-emerald-400 shrink-0' />
            <span className='hidden md:inline'>Drivers</span>
          </Link>
        </nav>
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}

        {/* 3. الجزء المتغير (Admin Dev + بروفايل المستخدم / دخول) */}
        <div
          ref={menuContainerRef}
          className='flex items-center gap-1.5 sm:gap-2 relative shrink-0'
        >
          <Link
            href='/admin'
            title='Admin Dev'
            aria-label='Admin Dev'
            className='p-2 sm:px-3 sm:py-2 rounded-xl text-xs font-bold text-purple-200 bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/30 transition-colors flex items-center gap-1.5'
          >
            <SlidersHorizontal className='w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0' />
            <span className='hidden lg:inline whitespace-nowrap'>
              Admin Dev
            </span>
          </Link>

          {loadingAuth ? (
            <div className='w-9 h-9 sm:w-28 sm:h-9 rounded-xl bg-white/10 animate-pulse border border-white/10' />
          ) : navUser && navUser.role ? (
            <>
              <button
                type='button'
                onClick={() => setProfileOpen((prev) => !prev)}
                title={`${navUser.fullName} (${navUser.role})`}
                aria-label='حساب المستخدم'
                className='flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white transition-colors cursor-pointer'
              >
                <UserCheck className='w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-400 shrink-0' />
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
                  className='fixed sm:absolute right-2.5 sm:right-0 top-14 sm:top-12 w-[calc(100vw-1.25rem)] max-w-[265px] sm:w-72 rounded-xl sm:rounded-2xl border border-slate-700/80 bg-slate-950 backdrop-blur-md p-3 sm:p-4 space-y-2.5 sm:space-y-3.5 z-50 shadow-2xl text-[11px] sm:text-xs text-left'
                >
                  {/* Header: Name, Role Badge & Email */}
                  <div className='border-b border-slate-800 pb-2 sm:pb-3 space-y-1'>
                    <div className='flex items-center justify-between gap-1.5'>
                      <p className='font-bold text-white text-xs sm:text-sm truncate'>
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
                    <div className='flex items-center justify-between gap-2 rounded-lg bg-slate-900 px-2.5 py-1.5 border border-slate-800'>
                      <span className='text-slate-400 text-[10px] sm:text-xs'>
                        Role
                      </span>
                      <span className='font-semibold text-emerald-400 uppercase tracking-wide text-[10px] sm:text-[11px]'>
                        {navUser.role}
                      </span>
                    </div>

                    <div className='flex items-center justify-between gap-2 rounded-lg bg-slate-900 px-2.5 py-1.5 border border-slate-800'>
                      <span className='text-slate-400 text-[10px] sm:text-xs'>
                        Phone
                      </span>
                      <span className='font-medium text-slate-100 truncate text-[10px] sm:text-[11px]'>
                        {navUser.phone || 'Not registered'}
                      </span>
                    </div>
                  </div>

                  {/* Actions: Profile & Logout */}
                  <div className='pt-2 sm:pt-2.5 border-t border-slate-800 flex items-center gap-1.5 sm:gap-2'>
                    <Link
                      href='/track'
                      onClick={() => setProfileOpen(false)}
                      className='flex-1 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg sm:rounded-xl bg-blue-500/20 hover:bg-blue-500/30 border border-blue-400/30 text-blue-200 font-semibold inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-colors text-[11px] sm:text-xs'
                    >
                      <Route className='w-3 h-3 sm:w-3.5 sm:h-3.5 text-blue-400 shrink-0' />
                      <span>Profile</span>
                    </Link>

                    <button
                      type='button'
                      onClick={handleLogout}
                      className='px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg sm:rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-rose-200 font-semibold inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer text-[11px] sm:text-xs'
                    >
                      <LogOut className='w-3 h-3 sm:w-3.5 sm:h-3.5 text-rose-400 shrink-0' />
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
              className='p-2 sm:px-4 sm:py-2 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 transition-all active:scale-95 flex items-center gap-1.5'
            >
              <ShieldCheck className='w-4 h-4 shrink-0' />
              <span className='hidden sm:inline'>Login</span>
            </Link>
          )}
        </div>
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
        {/* ===================== */}
      </div>
    </header>
  );
}
