'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PhoneCall, CheckCircle2, LogOut } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { validateEgyptianPhone } from '@/lib/validators';

export default function CustomerPhonePrompt() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [userId, setUserId] = useState<string | null>(null);
  const [needsPhone, setNeedsPhone] = useState(false);
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    let mounted = true;
    let supabase: ReturnType<typeof createClient>;
    try {
      supabase = createClient();
    } catch {
      return;
    }

    async function checkProfilePhone() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!mounted || !user) {
        if (mounted) {
          setUserId(null);
          setNeedsPhone(false);
        }
        return;
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('phone, role')
        .eq('id', user.id)
        .maybeSingle();

      if (!mounted) return;

      // استثناء السائق لو له سجل في drivers (أو حسب سياستك)
      const { data: driverRow } = await supabase
        .from('drivers')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!mounted) return;

      setUserId(user.id);

      const hasDigits = (profile?.phone || '').replace(/\D/g, '').length >= 8;
      if (!driverRow && !hasDigits) {
        setNeedsPhone(true);
      } else {
        setNeedsPhone(false);
      }
    }

    checkProfilePhone();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      checkProfilePhone();
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // قفل التمرير الخلفي أثناء القفل الإجباري
  useEffect(() => {
    if (!needsPhone) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [needsPhone]);

  async function handleSavePhone(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);

    const check = validateEgyptianPhone(phone);
    if (!check.isValid || !check.normalized || !userId) {
      setErrorMsg(check.error || 'أدخل رقم هاتف مصري صحيح مكون من 11 رقماً.');
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('profiles')
        .update({ phone: check.normalized })
        .eq('id', userId);

      if (error) {
        setErrorMsg('تعذر حفظ رقم الهاتف حالياً.');
        return;
      }

      setNeedsPhone(false);
      setSavedNotice(true);
      router.refresh();

      const nextPath = searchParams.get('next');
      if (nextPath && nextPath.startsWith('/')) {
        router.replace(nextPath);
      }

      setTimeout(() => {
        if (mountedRefSafe()) setSavedNotice(false);
      }, 3000);
    } catch {
      setErrorMsg('حدث خطأ أثناء حفظ رقم الهاتف.');
    } finally {
      setSaving(false);
    }
  }

  function mountedRefSafe() {
    return typeof window !== 'undefined';
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      setNeedsPhone(false);
      setUserId(null);
      router.replace('/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  if (savedNotice) {
    return (
      <div
        dir='rtl'
        className='p-3.5 sm:px-4 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs sm:text-sm flex items-center gap-2.5 shadow-sm'
      >
        <CheckCircle2 className='w-4 h-4 text-emerald-400 shrink-0' />
        <span>تم حفظ رقم الموبايل بنجاح وأصبح حسابك جاهزاً للطلب.</span>
      </div>
    );
  }

  if (!needsPhone) return null;

  return (
    <div
      dir='rtl'
      role='dialog'
      aria-modal='true'
      aria-labelledby='phone-gate-title'
      className='fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4'
    >
      <form
        onSubmit={handleSavePhone}
        className='w-full max-w-md rounded-2xl glass-panel border border-emerald-400/35 p-5 sm:p-6 space-y-4 shadow-2xl'
      >
        <div className='space-y-1.5'>
          <div className='flex items-center gap-2 text-base font-extrabold text-white'>
            <PhoneCall className='w-5 h-5 text-emerald-400 shrink-0' />
            <h2 id='phone-gate-title'>إكمال رقم الموبايل مطلوب</h2>
          </div>
          {errorMsg ? (
            <p className='text-xs font-medium text-rose-300'>{errorMsg}</p>
          ) : (
            <p className='text-xs text-slate-300 leading-relaxed'>
              لا يمكنك متابعة استخدام الحساب قبل تسجيل رقم موبايل مصري صحيح
              للتواصل وتأكيد الطلبات.
            </p>
          )}
        </div>

        <div className='space-y-3'>
          <input
            type='tel'
            inputMode='numeric'
            dir='ltr'
            maxLength={11}
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder='010xxxxxxxx'
            aria-label='رقم الموبايل المصري'
            className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/85 border border-slate-400/30 focus:border-emerald-400/70 focus:outline-none text-white text-sm text-left tracking-wider transition-colors'
          />

          <button
            type='submit'
            disabled={saving || signingOut}
            className='w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-bold transition-all active:scale-[0.99] cursor-pointer'
          >
            {saving ? 'جاري الحفظ...' : 'حفظ والمتابعة'}
          </button>
        </div>

        <div className='pt-2 border-t border-white/10 flex items-center justify-between text-xs text-slate-400'>
          <span>إجباري لمرة واحدة</span>
          <button
            type='button'
            onClick={handleSignOut}
            disabled={signingOut || saving}
            className='inline-flex items-center gap-1.5 text-rose-300 hover:text-rose-200 cursor-pointer disabled:opacity-50'
          >
            <LogOut className='w-3.5 h-3.5' />
            {signingOut ? 'جاري الخروج...' : 'تسجيل الخروج'}
          </button>
        </div>
      </form>
    </div>
  );
}
