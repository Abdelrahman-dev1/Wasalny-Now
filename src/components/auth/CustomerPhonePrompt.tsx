'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { PhoneCall, CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { validateEgyptianPhone } from '@/lib/validators';
import { SITE_CONFIG } from '@/app/config/site';

export default function CustomerPhonePrompt() {
  const [userId, setUserId] = useState<string | null>(null);
  const [needsPhone, setNeedsPhone] = useState(false);
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    let mounted = true;
    let supabase;
    try {
      supabase = createClient();
    } catch {
      return;
    }

    async function checkProfilePhone() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!mounted || !user || !user.email) return;
      if (user.email.toLowerCase() === SITE_CONFIG.adminEmail.toLowerCase()) {
        return;
      }

      const { data: driverRow } = await supabase
        .from('drivers')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!mounted || driverRow) return;

      const { data: profile } = await supabase
        .from('profiles')
        .select('phone')
        .eq('id', user.id)
        .maybeSingle();

      if (!mounted) return;

      setUserId(user.id);
      if (!profile?.phone) {
        setNeedsPhone(true);
      }
    }

    checkProfilePhone();

    return () => {
      mounted = false;
    };
  }, []);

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
        setSaving(false);
        return;
      }

      setNeedsPhone(false);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } catch {
      setErrorMsg('حدث خطأ أثناء حفظ رقم الهاتف.');
    } finally {
      setSaving(false);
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
    <form
      dir='rtl'
      onSubmit={handleSavePhone}
      className='rounded-2xl glass-panel border border-blue-400/30 p-4 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 shadow-lg'
    >
      <div className='space-y-1 min-w-0'>
        <div className='flex items-center gap-2 text-sm font-extrabold text-white'>
          <PhoneCall className='w-4 h-4 text-blue-400 shrink-0' />
          <span>أكمل رقم الموبايل لتأكيد الطلبات والتواصل السريع</span>
        </div>
        {errorMsg ? (
          <p className='text-xs font-medium text-rose-300'>{errorMsg}</p>
        ) : (
          <p className='text-xs text-slate-300'>
            يُطلب مرة واحدة فقط بعد الدخول بحساب Google.
          </p>
        )}
      </div>

      <div className='flex items-center gap-2 w-full sm:w-auto shrink-0'>
        <input
          type='tel'
          inputMode='numeric'
          dir='ltr'
          maxLength={11}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder='010xxxxxxxx'
          aria-label='رقم الموبايل المصري'
          className='flex-1 sm:w-44 px-3.5 py-2 rounded-xl bg-slate-900/75 border border-slate-400/25 focus:border-blue-400/60 focus:outline-none text-white text-sm text-left tracking-wider transition-colors'
        />
        <button
          type='submit'
          disabled={saving}
          className='px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs sm:text-sm font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer'
        >
          {saving ? 'Saving...' : 'Save'}
        </button>
      </div>
    </form>
  );
}
