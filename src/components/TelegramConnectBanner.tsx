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

  if (isLinked) {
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
          onClick={() => void handleUnlink()}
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
      className={`rounded-2xl border border-sky-400/35 bg-slate-900/90 text-slate-200 flex flex-col gap-2.5 ${
        compact ? 'p-3.5 text-xs' : 'p-4 text-xs sm:text-sm'
      }`}
    >
      <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-3'>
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
              : 'افتح البوت في تليجرام واضغط Start، ثم ارجع هنا وسيتم تأكيد الربط تلقائياً.'}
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

          {connectUrl ? (
            <button
              type='button'
              onClick={() => void handleCopyLink()}
              title='نسخ رابط الربط'
              className='p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer transition'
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

      {feedbackMsg ? (
        <div className='rounded-xl bg-amber-500/10 border border-amber-400/30 px-3 py-2 text-[11px] font-semibold text-amber-200 flex items-center gap-1.5'>
          <AlertCircle className='w-3.5 h-3.5 text-amber-300 shrink-0' />
          <span>{feedbackMsg}</span>
        </div>
      ) : null}
    </div>
  );
}
