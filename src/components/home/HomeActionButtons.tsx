'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ShieldAlert,
  MessageCircle,
  User,
  X,
  Lock,
  AlertCircle,
  Megaphone,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

const ADMIN_WHATSAPP_NUMBER = '201016605189';

export function HomeActionButtons() {
  const [banInfo, setBanInfo] = useState<{
    isBanned: boolean;
    banReason: string | null;
  }>({
    isBanned: false,
    banReason: null,
  });

  const [blockedModalAction, setBlockedModalAction] = useState<string | null>(
    null,
  );

  useEffect(() => {
    let active = true;

    async function checkBan() {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) return;

        const { data } = await supabase
          .from('profiles')
          .select('is_banned, ban_reason')
          .eq('id', user.id)
          .maybeSingle();

        if (active && data?.is_banned) {
          setBanInfo({
            isBanned: true,
            banReason: data.ban_reason || null,
          });
        }
      } catch {
        // تجاهل في حالة عدم الاتصال
      }
    }

    checkBan();
    return () => {
      active = false;
    };
  }, []);

  const whatsappUrl = `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    'السلام عليكم، حسابي في وصلني ناو محظور وأرغب في التواصل مع الإدارة لمراجعة وفك الحظر.',
  )}`;

  // لو الحساب محظور: نمنع الانتقال ونفتح نافذة الحظر المصممة باحترافية
  if (banInfo.isBanned) {
    return (
      <>
        <div className='flex flex-wrap items-center gap-3.5 pt-2'>
          <button
            type='button'
            onClick={() => setBlockedModalAction('إنشاء طلب جديد')}
            className='group px-6 py-3.5 rounded-2xl font-bold text-white bg-gradient-to-r from-rose-700 via-rose-600 to-slate-800 border border-rose-400/30 shadow-lg shadow-rose-950/40 hover:opacity-95 transition-all active:scale-95 flex items-center gap-2 cursor-pointer'
          >
            <Lock className='w-4 h-4 text-rose-200' />
            <span>اطلب الآن</span>
          </button>

          <button
            type='button'
            onClick={() => setBlockedModalAction('الدخول لبوابة السائق')}
            className='px-5 py-3.5 rounded-2xl font-bold text-slate-200 bg-white/10 hover:bg-white/15 border border-rose-500/35 transition-all active:scale-95 flex items-center gap-2 cursor-pointer'
          >
            <Lock className='w-4 h-4 text-rose-300' />
            <span>بوابة السائق</span>
          </button>
        </div>

        {/* نافذة الحظر المنبثقة بتصميم احترافي متناسق */}
        {blockedModalAction ? (
          <div
            onClick={() => setBlockedModalAction(null)}
            className='fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07090e]/85 backdrop-blur-md animate-fadeIn'
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className='relative w-full max-w-md rounded-3xl bg-gradient-to-b from-[#0e1626] via-[#0b111e] to-[#07090e] border border-rose-500/40 p-6 sm:p-7 text-right space-y-5 shadow-[0_0_50px_rgba(244,63,94,0.18)] overflow-hidden'
            >
              {/* خط إضاءة علوي متدرج */}
              <div className='absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400' />

              {/* زر الإغلاق */}
              <button
                type='button'
                onClick={() => setBlockedModalAction(null)}
                aria-label='إغلاق'
                className='absolute left-4 top-4 p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition cursor-pointer'
              >
                <X className='w-4 h-4' />
              </button>

              {/* الهيدر والأيقونة */}
              <div className='flex items-center gap-3.5 pt-1'>
                <div className='relative w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-500/25 to-rose-900/40 border border-rose-400/40 flex items-center justify-center shrink-0 shadow-inner'>
                  <ShieldAlert className='w-7 h-7 text-rose-400' />
                  <span className='absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-rose-600 border-2 border-[#0e1626] flex items-center justify-center'>
                    <Lock className='w-2.5 h-2.5 text-white' />
                  </span>
                </div>
                <div className='space-y-1'>
                  <span className='inline-block px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/30 text-rose-300 text-[10px] font-extrabold'>
                    حساب موقوف مؤقتاً
                  </span>
                  <h3 className='text-base sm:text-lg font-extrabold text-white leading-snug'>
                    غير مسموح بـ {blockedModalAction}
                  </h3>
                </div>
              </div>

              {/* صندوق سبب الحظر */}
              <div className='p-4 rounded-2xl bg-rose-950/35 border border-rose-500/30 space-y-1.5'>
                <div className='flex items-center gap-1.5 text-[11px] font-extrabold text-rose-300'>
                  <AlertCircle className='w-3.5 h-3.5 text-rose-400 shrink-0' />
                  <span>سبب الحظر المسجل من الإدارة:</span>
                </div>
                <p className='text-xs sm:text-sm font-bold text-white leading-relaxed pr-5'>
                  {banInfo.banReason || 'مخالفة شروط وسياسات استخدام المنصة.'}
                </p>
              </div>

              {/* توضيح الصلاحيات المتاحة */}
              <p className='text-xs text-slate-300 leading-relaxed bg-white/[0.03] border border-white/5 rounded-2xl p-3.5'>
                تم إيقاف إمكانية طلب رحلات جديدة أو التقديم كسائق على هذا
                الحساب، ولكن يمكنك الدخول إلى{' '}
                <strong className='text-blue-300'>صفحة البروفايل</strong>{' '}
                لمراجعة إحصائياتك وسجلاتك السابقة. لفك الحظر تواصل مع الإدارة:
              </p>

              {/* أزرار الإجراءات */}
              <div className='flex flex-col gap-2.5 pt-1'>
                <a
                  href={whatsappUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/50 transition active:scale-[0.99]'
                >
                  <MessageCircle className='w-4 h-4 shrink-0' />
                  <span>تواصل مع الإدارة واتساب (01016605189)</span>
                </a>

                <Link
                  href='/track'
                  onClick={() => setBlockedModalAction(null)}
                  className='w-full py-3 px-4 rounded-2xl bg-slate-800/90 hover:bg-slate-800 border border-slate-700/90 text-slate-200 hover:text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition'
                >
                  <User className='w-4 h-4 text-blue-400 shrink-0' />
                  <span>عرض البروفايل والإحصائيات</span>
                </Link>
              </div>
            </div>
          </div>
        ) : null}
      </>
    );
  }

  // الوضع الطبيعي للعميل غير المحظور
  return (
    <div className='flex flex-wrap items-center gap-2.5 sm:gap-3.5 pt-2'>
      <Link
        href='/order/new'
        className='group px-4 py-2.5 sm:px-6 sm:py-3.5 rounded-2xl text-sm sm:text-base font-bold text-white bg-gradient-to-r from-purple-600 via-blue-600 to-emerald-600 hover:opacity-95 transition-all active:scale-95 flex items-center gap-2'
      >
        <ArrowRight className='w-4 h-4 sm:w-5 sm:h-5 transition-transform duration-300 group-hover:translate-x-1.5 animate-[pulse_1s_ease-in-out_infinite]' />
        <span>اطلب الآن</span>
      </Link>

      <Link
        href='/driver'
        className='px-4 py-2.5 sm:px-5 sm:py-3.5 rounded-2xl text-sm sm:text-base font-bold text-slate-100 bg-white/10 hover:bg-white/15 border border-white/15 transition-all active:scale-95'
      >
        بوابة السائق
      </Link>

      <Link
        href='/ads'
        className='group px-4 py-2.5 sm:px-5 sm:py-3.5 rounded-2xl text-sm sm:text-base font-bold text-amber-100 bg-gradient-to-r from-amber-500/20 via-emerald-500/15 to-sky-500/20 hover:from-amber-500/30 hover:via-emerald-500/25 hover:to-sky-500/30 border border-amber-400/35 hover:border-amber-300/60 shadow-md shadow-amber-950/25 transition-all active:scale-95 flex items-center gap-2'
      >
        <Megaphone className='w-4 h-4 sm:w-5 sm:h-5 text-amber-300 shrink-0 transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-110 animate-[pulse_2.2s_ease-in-out_infinite]' />
        <span>الإعلانات والعروض</span>
      </Link>
    </div>
  );
}
