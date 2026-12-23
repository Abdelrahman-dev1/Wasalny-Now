'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  ShieldAlert,
  MessageCircle,
  User,
  Lock,
  AlertCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

const ADMIN_WHATSAPP_NUMBER = '201016605189';

// مسارات مسموح للعميل المحظور تصفحها (البروفايل، الرئيسية، الدخول)
// const ALLOWED_BANNED_PREFIXES = ['/', '/track', '/auth'];
const ALLOWED_BANNED_PREFIXES = ['/', '/track', '/auth', '/ads'];

function isPathAllowedForBannedUser(pathname: string | null): boolean {
  if (!pathname) return true;
  if (pathname === '/') return true;
  return ALLOWED_BANNED_PREFIXES.some(
    (prefix) => prefix !== '/' && pathname.startsWith(prefix),
  );
}

export function GlobalBanGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [banState, setBanState] = useState<{
    checked: boolean;
    isBanned: boolean;
    banReason: string | null;
  }>({
    checked: false,
    isBanned: false,
    banReason: null,
  });

  useEffect(() => {
    let active = true;

    async function verifyUserBan() {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          if (active) {
            setBanState({ checked: true, isBanned: false, banReason: null });
          }
          return;
        }

        const { data } = await supabase
          .from('profiles')
          .select('is_banned, ban_reason')
          .eq('id', user.id)
          .maybeSingle();

        if (active) {
          setBanState({
            checked: true,
            isBanned: Boolean(data?.is_banned),
            banReason: data?.ban_reason || null,
          });
        }
      } catch {
        if (active) {
          setBanState({ checked: true, isBanned: false, banReason: null });
        }
      }
    }

    verifyUserBan();
    return () => {
      active = false;
    };
  }, [pathname]);

  const blockedOnCurrentRoute =
    banState.checked &&
    banState.isBanned &&
    !isPathAllowedForBannedUser(pathname);

  if (blockedOnCurrentRoute) {
    const whatsappUrl = `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(
      'السلام عليكم، حسابي في وصلني ناو محظور وأرغب في التواصل مع الإدارة لمراجعة وفك الحظر.',
    )}`;

    return (
      <div className='max-w-lg mx-auto my-8 rounded-3xl bg-gradient-to-b from-[#0e1626] via-[#0b111e] to-[#07090e] border border-rose-500/45 p-6 sm:p-8 text-right space-y-5 shadow-[0_0_50px_rgba(244,63,94,0.18)] relative overflow-hidden'>
        <div className='absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400' />

        <div className='flex items-center gap-3.5 pt-1'>
          <div className='relative w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-500/25 to-rose-900/40 border border-rose-400/40 flex items-center justify-center shrink-0'>
            <ShieldAlert className='w-7 h-7 text-rose-400' />
            <span className='absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-rose-600 border-2 border-[#0e1626] flex items-center justify-center'>
              <Lock className='w-2.5 h-2.5 text-white' />
            </span>
          </div>
          <div className='space-y-1'>
            <span className='inline-block px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/30 text-rose-300 text-[10px] font-extrabold'>
              حساب محظور
            </span>
            <h1 className='text-lg sm:text-xl font-extrabold text-white'>
              تم إيقاف الوصول لهذه الصفحة
            </h1>
          </div>
        </div>

        <div className='p-4 rounded-2xl bg-rose-950/35 border border-rose-500/30 space-y-1.5'>
          <div className='flex items-center gap-1.5 text-[11px] font-extrabold text-rose-300'>
            <AlertCircle className='w-3.5 h-3.5 text-rose-400 shrink-0' />
            <span>سبب الحظر:</span>
          </div>
          <p className='text-xs sm:text-sm font-bold text-white leading-relaxed pr-5'>
            {banState.banReason || 'مخالفة شروط وسياسات استخدام المنصة.'}
          </p>
        </div>

        <p className='text-xs text-slate-300 leading-relaxed bg-white/[0.03] border border-white/5 rounded-2xl p-3.5'>
          حسابك محظور حالياً من إنشاء الطلبات أو التقديم كسائق. يمكنك مراجعة
          ملفك الشخصي وإحصائياتك وسجلاتك السابقة من البروفايل، أو التواصل مع
          الإدارة لطلب مراجعة وفك الحظر:
        </p>

        <div className='flex flex-col gap-2.5 pt-1'>
          <a
            href={whatsappUrl}
            target='_blank'
            rel='noopener noreferrer'
            className='w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/50 transition'
          >
            <MessageCircle className='w-4 h-4 shrink-0' />
            <span>تواصل مع الإدارة واتساب (01016605189)</span>
          </a>

          <Link
            href='/track'
            className='w-full py-3 px-4 rounded-2xl bg-slate-800/90 hover:bg-slate-800 border border-slate-700/90 text-slate-200 hover:text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition'
          >
            <User className='w-4 h-4 text-blue-400 shrink-0' />
            <span>الذهاب إلى البروفايل والإحصائيات</span>
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
