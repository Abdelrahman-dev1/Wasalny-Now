'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Navigation,
  ShieldCheck,
  Truck,
  Search,
  LogOut,
  UserCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { SITE_CONFIG } from '@/app/config/site';

type SessionRole = 'admin' | 'driver' | 'customer' | null;

interface NavUserState {
  email: string;
  label: string;
  role: SessionRole;
}

export default function Navbar() {
  const router = useRouter();
  const [navUser, setNavUser] = useState<NavUserState | null>(null);

  useEffect(() => {
    let mounted = true;
    let supabase;
    try {
      supabase = createClient();
    } catch {
      return;
    }

    async function syncUser() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!mounted) return;

      if (!user || !user.email) {
        setNavUser(null);
        return;
      }

      const email = user.email.toLowerCase();
      if (email === SITE_CONFIG.adminEmail.toLowerCase()) {
        setNavUser({
          email,
          label: 'Abdo Admin',
          role: 'admin',
        });
        return;
      }

      const { data: driverRow } = await supabase
        .from('drivers')
        .select('id, approval_status')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!mounted) return;

      if (driverRow) {
        setNavUser({
          email,
          label:
            (user.user_metadata?.full_name as string | undefined) ||
            email.split('@')[0],
          role: 'driver',
        });
        return;
      }

      setNavUser({
        email,
        label:
          (user.user_metadata?.full_name as string | undefined) ||
          email.split('@')[0],
        role: 'customer',
      });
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

  async function handleLogout() {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      setNavUser(null);
      router.refresh();
      router.push('/');
    } catch {
      // تجاهل خطأ تسجيل الخروج إن لم تتوفر المفاتيح
    }
  }

  const badgeStyle: Record<Exclude<SessionRole, null>, string> = {
    admin: 'bg-purple-500/20 text-purple-200 border-purple-400/35',
    driver: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35',
    customer: 'bg-blue-500/20 text-blue-200 border-blue-400/35',
  };

  return (
    <header className='sticky top-0 z-40 glass-panel border-b border-slate-400/15'>
      <div className='max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2'>
        <Link href='/' className='flex items-center gap-2.5 group shrink-0'>
          <div className='w-9 h-9 rounded-xl bg-gradient-to-tr from-purple-600 via-blue-600 to-emerald-500 flex items-center justify-center shadow-md transition-transform duration-200 group-hover:scale-105'>
            <Navigation className='w-5 h-5 text-white' />
          </div>
          <span
            dir='ltr'
            className='text-lg font-extrabold tracking-tight bg-gradient-to-r from-white via-blue-100 to-purple-200 bg-clip-text text-transparent'
          >
            {SITE_CONFIG.name}
          </span>
        </Link>

        <nav className='hidden md:flex items-center gap-1.5'>
          <Link
            href='/'
            className='px-3 py-2 rounded-lg text-sm font-semibold text-slate-200 hover:text-white hover:bg-white/10 transition-colors'
          >
            Home
          </Link>
          <Link
            href='/track'
            className='px-3 py-2 rounded-lg text-sm font-semibold text-slate-200 hover:text-white hover:bg-white/10 transition-colors flex items-center gap-1.5'
          >
            <Search className='w-4 h-4 text-blue-400' />
            <span>Track</span>
          </Link>
          <Link
            href='/driver'
            className='px-3 py-2 rounded-lg text-sm font-semibold text-slate-200 hover:text-white hover:bg-white/10 transition-colors flex items-center gap-1.5'
          >
            <Truck className='w-4 h-4 text-emerald-400' />
            <span>Drivers</span>
          </Link>
        </nav>

        <div className='flex items-center gap-2'>
          {/* أيقونة تنقل سريعة للأدمن أثناء التطوير فقط - تُزال قبل النشر النهائي */}
          <Link
            href='/admin'
            title='Admin Dev Shortcut'
            className='px-2.5 py-2 rounded-xl text-xs font-bold text-purple-200 bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/30 transition-colors flex items-center gap-1'
          >
            <SlidersHorizontal className='w-3.5 h-3.5' />
            <span className='hidden sm:inline'>Admin Dev</span>
          </Link>

          {navUser && navUser.role ? (
            <div className='flex items-center gap-2'>
              <div className='flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs font-bold text-white'>
                <UserCheck className='w-3.5 h-3.5 text-emerald-400 shrink-0' />
                <span className='max-w-[90px] sm:max-w-[130px] truncate'>
                  {navUser.label}
                </span>
                <span
                  dir='ltr'
                  className={`px-2 py-0.5 rounded-md border text-[11px] uppercase ${badgeStyle[navUser.role]}`}
                >
                  {navUser.role}
                </span>
              </div>

              <button
                type='button'
                onClick={handleLogout}
                title='Logout'
                className='p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 transition-colors cursor-pointer'
              >
                <LogOut className='w-4 h-4' />
              </button>
            </div>
          ) : (
            <Link
              href='/login'
              className='px-4 py-2 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 transition-all active:scale-95 flex items-center gap-1.5'
            >
              <ShieldCheck className='w-4 h-4' />
              <span>Login</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
