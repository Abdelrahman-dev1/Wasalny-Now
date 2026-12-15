'use client';

import Link from 'next/link';
import { ShieldAlert, MessageCircle, User } from 'lucide-react';

interface BannedAccountBlockerProps {
  banReason?: string | null;
  actionLabel?: string;
}

const ADMIN_WHATSAPP_NUMBER = '201016605189'; // رقم الإدارة بصيغة دولية لمصر

export function BannedAccountBlocker({
  banReason,
  actionLabel = 'استخدام هذه الخدمة',
}: BannedAccountBlockerProps) {
  const whatsappMessage = encodeURIComponent(
    'السلام عليكم، حسابي في وصلني ناو محظور وأرغب في التواصل مع الإدارة لمراجعة وفك الحظر.',
  );
  const whatsappUrl = `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${whatsappMessage}`;

  return (
    <div className='max-w-xl mx-auto my-8 rounded-3xl glass-panel p-6 sm:p-8 border border-rose-500/45 bg-gradient-to-br from-rose-950/50 via-slate-950/95 to-slate-900/90 text-center space-y-5 shadow-2xl'>
      <div className='w-16 h-16 mx-auto rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center'>
        <ShieldAlert className='w-8 h-8 text-rose-400' />
      </div>

      <div className='space-y-2'>
        <h2 className='text-xl sm:text-2xl font-extrabold text-white'>
          تم إيقاف هذا الحساب مؤقتاً
        </h2>
        <p className='text-xs sm:text-sm text-slate-300 leading-relaxed'>
          عذراً، لا يمكنك {actionLabel} لأن حسابك محظور حالياً من قبل الإدارة.
          يمكنك فقط تصفح ملفك الشخصي ومراجعة سجل رحلاتك وإحصائياتك السابقة.
        </p>
      </div>

      <div className='p-4 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-right space-y-1'>
        <span className='text-[11px] font-bold text-rose-300 block'>
          سبب الحظر المسجل:
        </span>
        <p className='text-xs sm:text-sm font-extrabold text-white'>
          {banReason?.trim() || 'مخالفة شروط وسياسات استخدام المنصة.'}
        </p>
      </div>

      <div className='p-4 rounded-2xl bg-slate-900/85 border border-slate-800 space-y-3'>
        <p className='text-xs text-slate-300 font-semibold'>
          للاستفسار أو طلب مراجعة وفك الحظر، يرجى التواصل مباشرة مع إدارة المنصة
          عبر واتساب:
        </p>

        <div className='flex flex-col sm:flex-row items-center justify-center gap-3'>
          <a
            href={whatsappUrl}
            target='_blank'
            rel='noopener noreferrer'
            className='w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 transition'
          >
            <MessageCircle className='w-4 h-4' />
            <span>تواصل واتساب (01016605189)</span>
          </a>

          <Link
            href='/track'
            className='w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition'
          >
            <User className='w-4 h-4 text-blue-400' />
            <span>العودة للبروفايل والإحصائيات</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
