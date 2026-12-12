'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Send, CheckCircle2, RefreshCw, Unlink, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export interface TelegramConnectBannerProps {
  /** معرف صاحب الحساب المسموح له برؤية البانر (مثلاً ride.customer_id). لو غير محدد يُستخدم المستخدم الحالي. */
  userId?: string | null;
  /** وضع مضغوط لشاشة انتظار السواقين */
  compact?: boolean;
  onDismiss?: () => void;
}

const DEFAULT_BOT_USERNAME = 'WasalnyNowEgypt_bot';

function generateShortToken(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  }
  return Math.random().toString(36).slice(2, 14);
}

export function TelegramConnectBanner({
  userId,
  compact = false,
  onDismiss,
}: TelegramConnectBannerProps) {
  const [verifiedUserId, setVerifiedUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [isLinked, setIsLinked] = useState(false);
  const [telegramUsername, setTelegramUsername] = useState<string | null>(null);
  const [connectToken, setConnectToken] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  const loadTelegramStatus = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setChecking(true);

      try {
        const supabase = createClient();
        const { data: authData } = await supabase.auth.getUser();
        const currentAuthId = authData?.user?.id || null;

        // أمان: لو مفيش مستخدم مسجل دخول، أو البانر مخصص لشخص آخر (مثلاً السائق يفتح طلب العميل) -> اخفِ المكون تماماً
        if (!currentAuthId) {
          setVerifiedUserId(null);
          return;
        }

        if (userId && userId !== currentAuthId) {
          setVerifiedUserId(null);
          return;
        }

        setVerifiedUserId(currentAuthId);

        const { data: profile } = await supabase
          .from('profiles')
          .select('telegram_chat_id, telegram_username, telegram_connect_token')
          .eq('id', currentAuthId)
          .maybeSingle();

        if (profile?.telegram_chat_id) {
          setIsLinked(true);
          setTelegramUsername(profile.telegram_username || null);
          setConnectToken(profile.telegram_connect_token || null);
          return;
        }

        setIsLinked(false);
        setTelegramUsername(null);

        // ضمان وجود توكن أمان خاص بالعميل لمنع تخمين رابط الربط
        let activeToken = profile?.telegram_connect_token || null;
        if (!activeToken) {
          const newToken = generateShortToken();
          const { error: tokenErr } = await supabase
            .from('profiles')
            .update({ telegram_connect_token: newToken })
            .eq('id', currentAuthId);

          if (!tokenErr) {
            activeToken = newToken;
          }
        }

        setConnectToken(activeToken);
      } catch {
        // تجاهل صامتاً في حالة انقطاع الشبكة المؤقت
      } finally {
        setLoading(false);
        setChecking(false);
      }
    },
    [userId],
  );

  useEffect(() => {
    loadTelegramStatus(false);
  }, [loadTelegramStatus]);

  // تحديث تلقائي عند عودة العميل من تطبيق تليجرام إلى المتصفح
  useEffect(() => {
    if (isLinked || !verifiedUserId) return;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        loadTelegramStatus(true);
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [isLinked, verifiedUserId, loadTelegramStatus]);

  const cleanBotUsername = useMemo(() => {
    const raw =
      process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || DEFAULT_BOT_USERNAME;
    return String(raw).replace(/^@+/, '').trim() || DEFAULT_BOT_USERNAME;
  }, []);

  const connectUrl = useMemo(() => {
    if (!verifiedUserId) return null;
    const payload = connectToken
      ? `profile_${verifiedUserId}_${connectToken}`
      : `profile_${verifiedUserId}`;
    return `https://t.me/${cleanBotUsername}?start=${encodeURIComponent(payload)}`;
  }, [verifiedUserId, connectToken, cleanBotUsername]);

  const handleUnlink = async () => {
    if (!verifiedUserId || unlinking) return;
    setUnlinking(true);
    try {
      const supabase = createClient();
      const freshToken = generateShortToken();
      const { error } = await supabase
        .from('profiles')
        .update({
          telegram_chat_id: null,
          telegram_username: null,
          telegram_linked_at: null,
          telegram_connect_token: freshToken,
        })
        .eq('id', verifiedUserId);

      if (!error) {
        setIsLinked(false);
        setTelegramUsername(null);
        setConnectToken(freshToken);
      }
    } finally {
      setUnlinking(false);
    }
  };

  if (loading || dismissed || !verifiedUserId) return null;

  if (isLinked) {
    // في شاشة انتظار السواقين، لو مربوط خلاص نختفي عشان منعملش زحمة
    if (compact) return null;

    return (
      <div className='rounded-2xl border border-emerald-500/35 bg-emerald-950/30 p-3.5 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-2.5'>
        <div className='flex items-center gap-2 font-bold'>
          <CheckCircle2 className='w-4 h-4 text-emerald-400 shrink-0' />
          <span>
            حساب تليجرام مربوط بنجاح
            {telegramUsername
              ? ` (@${String(telegramUsername).replace(/^@+/, '')})`
              : ''}{' '}
            — ستصلك إشعارات القبول والتذكير مباشرة.
          </span>
        </div>

        <button
          type='button'
          onClick={handleUnlink}
          disabled={unlinking}
          className='px-2.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-300 inline-flex items-center gap-1 cursor-pointer transition disabled:opacity-50'
        >
          <Unlink className='w-3 h-3 text-rose-300' />
          <span>{unlinking ? 'جاري الفصل...' : 'فصل / تغيير الحساب'}</span>
        </button>
      </div>
    );
  }

  const handleClose = () => {
    setDismissed(true);
    onDismiss?.();
  };

  return (
    <div
      className={`rounded-2xl border border-sky-400/35 bg-slate-900/90 text-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        compact ? 'p-3.5 text-xs' : 'p-4 text-xs sm:text-sm'
      }`}
    >
      <div className='space-y-1'>
        <div className='flex items-center gap-2 font-extrabold text-sky-200'>
          <Send className='w-4 h-4 text-sky-400 shrink-0' />
          <span>
            {compact
              ? 'اربط تليجرام عشان تقدر تقفل الصفحة براحتك'
              : 'اربط حسابك بتليجرام لاستقبال إشعارات القبول والتذكير'}
          </span>
        </div>
        <p className='text-[11px] text-slate-400 leading-relaxed'>
          {compact
            ? 'أول ما سائق يقبل طلبك هيوصلك إشعار خاص على تليجرام فيه رابط العودة المباشر.'
            : 'الخدمة مجانية بالكامل وتصلك عليها رسالة فورية عند قبول الطلب أو تذكير الحجز المسبق.'}
        </p>
      </div>

      <div className='flex flex-wrap items-center gap-2 shrink-0'>
        {connectUrl ? (
          <a
            href={connectUrl}
            target='_blank'
            rel='noopener noreferrer'
            className='px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs inline-flex items-center gap-1.5 transition'
          >
            <CheckCircle2 className='w-3.5 h-3.5' />
            <span>ربط تليجرام الآن</span>
          </a>
        ) : null}

        <button
          type='button'
          onClick={() => loadTelegramStatus(true)}
          disabled={checking}
          title='تحديث حالة الربط بعد الضغط على Start في تليجرام'
          className='px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200 inline-flex items-center gap-1 cursor-pointer transition disabled:opacity-50'
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-sky-300 ${checking ? 'animate-spin' : ''}`}
          />
          <span>{checking ? 'جاري التحقق...' : 'تحديث'}</span>
        </button>

        <button
          type='button'
          onClick={handleClose}
          title='إغلاق التنبيه مؤقتاً'
          className='p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer transition'
        >
          <X className='w-3.5 h-3.5' />
        </button>
      </div>
    </div>
  );
}
