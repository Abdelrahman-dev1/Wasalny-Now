'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Send,
  CheckCircle2,
  RefreshCw,
  Unlink,
  X,
  Copy,
  Check,
  AlertCircle,
} from 'lucide-react';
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
    typeof crypto.getRandomValues === 'function'
  ) {
    const arr = new Uint8Array(6);
    crypto.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }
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
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const loadTelegramStatus = useCallback(
    async ({
      showFeedback = false,
      showSpinner = true,
    }: { showFeedback?: boolean; showSpinner?: boolean } = {}) => {
      if (showSpinner) {
        setLoading(true);
      } else if (showFeedback) {
        setChecking(true);
        setFeedbackMsg(null);
      }

      try {
        const supabase = createClient();
        const { data: authData, error: authErr } =
          await supabase.auth.getUser();
        const currentAuthId = authData?.user?.id || null;

        if (authErr || !currentAuthId) {
          if (authErr) {
            console.error(
              '[TelegramConnectBanner] auth.getUser error:',
              authErr,
            );
          }
          setVerifiedUserId(null);
          return;
        }

        if (userId && userId !== currentAuthId) {
          setVerifiedUserId(null);
          return;
        }

        setVerifiedUserId(currentAuthId);

        const { data: profile, error: profErr } = await supabase
          .from('profiles')
          .select('telegram_chat_id, telegram_username, telegram_connect_token')
          .eq('id', currentAuthId)
          .maybeSingle();

        if (profErr) {
          console.error(
            '[TelegramConnectBanner] profiles select error:',
            profErr,
          );
          if (showFeedback) {
            setFeedbackMsg('تعذر قراءة حالة الربط من قاعدة البيانات.');
          }
          return;
        }

        if (profile?.telegram_chat_id) {
          setIsLinked(true);
          setTelegramUsername(profile.telegram_username || null);
          setConnectToken(profile.telegram_connect_token || null);
          setFeedbackMsg(null);
          return;
        }

        setIsLinked(false);
        setTelegramUsername(null);

        let activeToken = profile?.telegram_connect_token || null;
        if (!activeToken) {
          const newToken = generateShortToken();
          const { error: tokenErr } = await supabase
            .from('profiles')
            .update({ telegram_connect_token: newToken })
            .eq('id', currentAuthId);

          if (tokenErr) {
            console.error(
              '[TelegramConnectBanner] token update error:',
              tokenErr,
            );
          } else {
            activeToken = newToken;
          }
        }

        setConnectToken(activeToken);

        if (showFeedback) {
          setFeedbackMsg(
            'لم يكتمل الربط بعد — تأكد من فتح البوت في تليجرام والضغط على Start.',
          );
        }
      } catch (err) {
        console.error('[TelegramConnectBanner] unexpected error:', err);
        if (showFeedback) {
          setFeedbackMsg('حدث خطأ مؤقت أثناء التحقق من حالة الربط.');
        }
      } finally {
        setLoading(false);
        setChecking(false);
      }
    },
    [userId],
  );

  useEffect(() => {
    void loadTelegramStatus({ showFeedback: false, showSpinner: true });
  }, [loadTelegramStatus]);

  // متابعة فورية عبر Realtime عند ربط الحساب من بوت تليجرام
  useEffect(() => {
    if (!verifiedUserId) return;

    const supabase = createClient();
    const channel = supabase
      .channel(`tg-profile-${verifiedUserId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${verifiedUserId}`,
        },
        (payload) => {
          console.log('[TelegramConnectBanner] Realtime payload:', payload.new);
          const nextRow = payload.new as {
            telegram_chat_id?: string | null;
            telegram_username?: string | null;
            telegram_connect_token?: string | null;
          };
          if (nextRow?.telegram_chat_id) {
            setIsLinked(true);
            setTelegramUsername(nextRow.telegram_username || null);
            setFeedbackMsg(null);
          } else {
            setIsLinked(false);
            setTelegramUsername(null);
            if (nextRow?.telegram_connect_token) {
              setConnectToken(nextRow.telegram_connect_token);
            }
          }
        },
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error(
            '[TelegramConnectBanner] Realtime channel status:',
            status,
          );
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [verifiedUserId]);

  // تحديث صامت عند العودة من تليجرام للمتصفح
  useEffect(() => {
    if (isLinked || !verifiedUserId) return;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void loadTelegramStatus({ showFeedback: false, showSpinner: false });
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

  const handleCopyLink = async () => {
    if (!connectUrl) return;
    try {
      await navigator.clipboard.writeText(connectUrl);
      setCopiedLink(true);
      setFeedbackMsg('تم نسخ رابط الربط — افتحه في تليجرام واضغط Start.');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setFeedbackMsg(connectUrl);
    }
  };

  const handleUnlink = async () => {
    if (!verifiedUserId || unlinking) return;
    setUnlinking(true);
    setFeedbackMsg(null);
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
      } else {
        console.error('[TelegramConnectBanner] unlink error:', error);
        setFeedbackMsg('تعذر فصل حساب تليجرام حالياً.');
      }
    } finally {
      setUnlinking(false);
    }
  };

  if (loading || dismissed || !verifiedUserId) return null;
  // ===============
  // ===============
  // ===============
  // ===============
if (isLinked) {
  return (
    <div className='rounded-xl border border-emerald-500/35 bg-emerald-950/30 px-3 py-2.5 sm:py-2 text-[11px] sm:text-xs text-emerald-200 flex items-start sm:items-center justify-between gap-2.5 min-w-0'>
      <div className='flex items-start sm:items-center gap-2 flex-1 min-w-0'>
        <CheckCircle2 className='w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5 sm:mt-0' />
        <div className='flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-0.5 sm:gap-x-1.5 min-w-0 leading-snug'>
          <span className='font-bold text-emerald-100'>
            تليجرام مربوط
            {telegramUsername ? (
              <span
                dir='ltr'
                className='inline-block mx-1 text-emerald-300 font-semibold'
              >
                @{String(telegramUsername).replace(/^@+/, '')}
              </span>
            ) : null}
          </span>
          {!compact ? (
            <span className='text-[10.5px] sm:text-xs text-emerald-200/80 font-medium'>
              إشعارات القبول والتذكير مفعّلة.
            </span>
          ) : null}
        </div>
      </div>

      <button
        type='button'
        onClick={() => void handleUnlink()}
        disabled={unlinking}
        className='px-2.5 py-1.5 sm:py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/90 text-[10px] sm:text-[11px] font-bold text-slate-200 inline-flex items-center justify-center gap-1 cursor-pointer transition disabled:opacity-50 shrink-0 whitespace-nowrap mt-0.5 sm:mt-0'
      >
        <Unlink className='w-3 h-3 text-rose-300 shrink-0' />
        <span>{unlinking ? 'فصل...' : 'فصل الحساب'}</span>
      </button>
    </div>
  );
}
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  const handleClose = () => {
    setDismissed(true);
    onDismiss?.();
  };

  return (
    <div
      className={`rounded-xl border border-sky-400/35 bg-slate-900/90 text-slate-200 flex flex-col gap-2.5 min-w-0 ${
        compact
          ? 'px-3 py-2 text-[11px]'
          : 'px-3 py-2.5 sm:p-3 text-[11px] sm:text-xs'
      }`}
    >
      <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0'>
        <div className='space-y-0.5 min-w-0 flex-1'>
          <div className='flex items-start justify-between gap-2 min-w-0'>
            <div className='flex items-start sm:items-center gap-1.5 font-extrabold text-sky-200 min-w-0'>
              <Send className='w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5 sm:mt-0' />
              <span className='leading-snug break-words'>
                {compact
                  ? 'اربط تليجرام لإشعارات القبول والعودة'
                  : 'اربط تليجرام لاستقبال إشعارات القبول والتذكير'}
              </span>
            </div>

            <button
              type='button'
              onClick={handleClose}
              title='إغلاق التنبيه مؤقتاً'
              aria-label='إغلاق التنبيه مؤقتاً'
              className='sm:hidden p-1 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-slate-300 cursor-pointer transition shrink-0'
            >
              <X className='w-3.5 h-3.5' />
            </button>
          </div>

          <p className='text-[10.5px] sm:text-[11px] text-slate-400 leading-relaxed'>
            {compact
              ? 'يصلك إشعار فوري عند قبول الطلب مع رابط العودة.'
              : 'افتح البوت واضغط Start، ثم ارجع ليتم التأكيد تلقائياً.'}
          </p>
        </div>

        <div className='flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0'>
          {connectUrl ? (
            <a
              href={connectUrl}
              target='_blank'
              rel='noopener noreferrer'
              className='flex-1 sm:flex-initial justify-center px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-[11px] inline-flex items-center gap-1 transition whitespace-nowrap'
            >
              <CheckCircle2 className='w-3.5 h-3.5 shrink-0' />
              <span>ربط تليجرام</span>
            </a>
          ) : null}

          {connectUrl ? (
            <button
              type='button'
              onClick={() => void handleCopyLink()}
              title='نسخ رابط الربط'
              aria-label='نسخ رابط الربط'
              className='p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer transition shrink-0'
            >
              {copiedLink ? (
                <Check className='w-3.5 h-3.5 text-emerald-400' />
              ) : (
                <Copy className='w-3.5 h-3.5 text-sky-300' />
              )}
            </button>
          ) : null}

          <button
            type='button'
            onClick={() =>
              void loadTelegramStatus({
                showFeedback: true,
                showSpinner: false,
              })
            }
            disabled={checking}
            title='تحديث حالة الربط بعد الضغط على Start في تليجرام'
            className='px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10.5px] sm:text-[11px] font-bold text-slate-200 inline-flex items-center gap-1 cursor-pointer transition disabled:opacity-50 shrink-0 whitespace-nowrap'
          >
            <RefreshCw
              className={`w-3 h-3 text-sky-300 shrink-0 ${checking ? 'animate-spin' : ''}`}
            />
            <span>{checking ? 'تحقق...' : 'تحديث'}</span>
          </button>

          <button
            type='button'
            onClick={handleClose}
            title='إغلاق التنبيه مؤقتاً'
            aria-label='إغلاق التنبيه مؤقتاً'
            className='hidden sm:inline-flex p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer transition shrink-0'
          >
            <X className='w-3.5 h-3.5' />
          </button>
        </div>
      </div>

      {feedbackMsg ? (
        <div className='rounded-lg bg-amber-500/10 border border-amber-400/30 px-2.5 py-1.5 text-[10.5px] sm:text-[11px] font-semibold text-amber-200 flex items-start gap-1.5 min-w-0 leading-snug'>
          <AlertCircle className='w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5' />
          <span className='break-words min-w-0'>{feedbackMsg}</span>
        </div>
      ) : null}
    </div>
  );
}
