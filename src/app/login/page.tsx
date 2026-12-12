'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Lock,
  Unlock,
  Mail,
  User,
  Phone,
  ShieldAlert,
  CheckCircle2,
  LogIn,
  UserPlus,
  ArrowRight,
  Eye,
  EyeOff,
  LogOut,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { validateEgyptianPhone } from '@/lib/validators';
import { SITE_CONFIG } from '../config/site';

interface FieldErrors {
  fullName?: string;
  phone?: string;
  email?: string;
  password?: string;
}

function getSafeNextPath(rawNext: string | null): string | null {
  if (!rawNext) return null;
  if (!rawNext.startsWith('/') || rawNext.startsWith('//')) return null;
  return rawNext;
}

function isValidEmailFormat(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isUnauthorized = searchParams.get('unauthorized') === '1';
  const stepParam = searchParams.get('step');
  const nextPath = getSafeNextPath(searchParams.get('next'));

  const [mode, setMode] = useState<'signin' | 'signup' | 'complete-phone'>(
    stepParam === 'complete-phone' ? 'complete-phone' : 'signin',
  );
  const [userId, setUserId] = useState<string | null>(null);
  const [userFirstName, setUserFirstName] = useState<string>('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // فحص ذكي عند فتح الصفحة: لو اليوزر داخل بـ Google ومفيش رقم موبايل مسجل
  useEffect(() => {
    let active = true;
    async function checkSessionPhone() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active || !user) return;

      const { data: profile } = await supabase
        .from('profiles')
        .select('phone, full_name, role')
        .eq('id', user.id)
        .maybeSingle();

      if (!active) return;

      const rawName =
        profile?.full_name ||
        (user.user_metadata?.full_name as string | undefined) ||
        user.email?.split('@')[0] ||
        '';
      const firstName = rawName.trim().split(/\s+/)[0] || '';

      if (!profile?.phone) {
        setUserId(user.id);
        setUserFirstName(firstName);
        setFullName(rawName);
        setMode('complete-phone');
      } else if (stepParam === 'complete-phone') {
        router.replace(nextPath || '/');
      }
    }

    checkSessionPhone();
    return () => {
      active = false;
    };
  }, [stepParam, nextPath, router]);

  function validateFields(
    currentMode: 'signin' | 'signup' | 'complete-phone',
    values: {
      fullName: string;
      phone: string;
      email: string;
      password: string;
    },
  ): FieldErrors {
    const errors: FieldErrors = {};

    if (currentMode === 'complete-phone') {
      const phoneCheck = validateEgyptianPhone(values.phone);
      if (!values.phone.trim()) {
        errors.phone = 'رقم الموبايل مطلوب لتفعيل الحساب.';
      } else if (!phoneCheck.isValid) {
        errors.phone =
          phoneCheck.error || 'أدخل رقم موبايل مصري صحيح من 11 رقماً.';
      }
      return errors;
    }

    const cleanEmail = values.email.trim().toLowerCase();

    if (!cleanEmail) {
      errors.email = 'البريد الإلكتروني مطلوب.';
    } else if (!isValidEmailFormat(cleanEmail)) {
      errors.email = 'أدخل صيغة بريد إلكتروني صحيحة (مثال: name@example.com).';
    }

    if (!values.password) {
      errors.password = 'كلمة المرور مطلوبة.';
    } else if (values.password.length < 6) {
      errors.password = 'كلمة المرور يجب ألا تقل عن 6 أحرف.';
    }

    if (currentMode === 'signup') {
      const nameParts = values.fullName.trim().split(/\s+/).filter(Boolean);
      if (!values.fullName.trim()) {
        errors.fullName = 'الاسم مطلوب لإنشاء الحساب.';
      } else if (values.fullName.trim().length < 3 || nameParts.length < 2) {
        errors.fullName = 'اكتب الاسم الثلاثي أو الثنائي بوضوح.';
      }

      const phoneCheck = validateEgyptianPhone(values.phone);
      if (!values.phone.trim()) {
        errors.phone = 'رقم الموبايل مطلوب.';
      } else if (!phoneCheck.isValid) {
        errors.phone =
          phoneCheck.error || 'أدخل رقم موبايل مصري صحيح من 11 رقماً.';
      }
    }

    return errors;
  }

  function switchMode(nextMode: 'signin' | 'signup') {
    setMode(nextMode);
    setFieldErrors({});
    setTouched({});
    setErrorMsg(null);
    setInfoMsg(null);
    setShowPassword(false);
  }

  function handleFieldBlur(field: keyof FieldErrors) {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const nextErrors = validateFields(mode, {
      fullName,
      phone,
      email,
      password,
    });
    setFieldErrors(nextErrors);
  }

  function handleFieldChange(field: keyof FieldErrors, val: string) {
    const updated = {
      fullName: field === 'fullName' ? val : fullName,
      phone: field === 'phone' ? val : phone,
      email: field === 'email' ? val : email,
      password: field === 'password' ? val : password,
    };

    if (field === 'fullName') setFullName(val);
    if (field === 'phone') setPhone(val);
    if (field === 'email') setEmail(val);
    if (field === 'password') setPassword(val);

    if (errorMsg) setErrorMsg(null);

    if (touched[field] || Object.keys(fieldErrors).length > 0) {
      const nextErrors = validateFields(mode, updated);
      setFieldErrors(nextErrors);
    }
  }

  async function handleGoogleLogin() {
    setErrorMsg(null);
    setInfoMsg(null);
    setGoogleLoading(true);
    try {
      const supabase = createClient();
      const callbackUrl = new URL(`${window.location.origin}/auth/callback`);
      if (nextPath) {
        callbackUrl.searchParams.set('next', nextPath);
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: callbackUrl.toString(),
        },
      });

      if (error) {
        setErrorMsg('تعذر بدء تسجيل الدخول عبر Google. حاول مرة أخرى.');
        setGoogleLoading(false);
      }
    } catch {
      setErrorMsg('حدث خطأ أثناء الاتصال بخدمة Google.');
      setGoogleLoading(false);
    }
  }

  async function handleSignOutSwitchAccount() {
    setLoading(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      setUserId(null);
      setPhone('');
      switchMode('signin');
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    setTouched({
      fullName: true,
      phone: true,
      email: true,
      password: true,
    });

    const validationErrors = validateFields(mode, {
      fullName,
      phone,
      email,
      password,
    });
    setFieldErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      setErrorMsg('راجع الحقول المحددة باللون الأحمر قبل المتابعة.');
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();

      // حفظ رقم الموبايل الإجباري بعد الدخول بـ Google
      if (mode === 'complete-phone') {
        const phoneCheck = validateEgyptianPhone(phone);
        const {
          data: { user },
        } = await supabase.auth.getUser();

        const targetUserId = user?.id || userId;
        if (!targetUserId) {
          setErrorMsg('انتهت الجلسة، سجل الدخول مرة أخرى.');
          switchMode('signin');
          setLoading(false);
          return;
        }

        const loggedEmail = (user?.email || '').toLowerCase();
        const { data: existingProfile } = await supabase
          .from('profiles')
          .select('role, full_name')
          .eq('id', targetUserId)
          .maybeSingle();

        const preservedRole =
          existingProfile?.role === 'admin' ||
          existingProfile?.role === 'driver'
            ? existingProfile.role
            : 'customer';

        const { error: upsertError } = await supabase.from('profiles').upsert(
          {
            id: targetUserId,
            email: loggedEmail,
            full_name:
              existingProfile?.full_name ||
              fullName.trim() ||
              loggedEmail.split('@')[0],
            phone: phoneCheck.normalized,
            role: preservedRole,
          },
          { onConflict: 'id' },
        );

        if (upsertError) {
          setErrorMsg('تعذر حفظ رقم الموبايل حالياً. حاول مرة أخرى.');
          setLoading(false);
          return;
        }

        await supabase.auth.updateUser({
          data: { phone: phoneCheck.normalized },
        });

        router.refresh();
        router.push(nextPath || '/');
        return;
      }

      const cleanEmail = email.trim().toLowerCase();

      if (mode === 'signin') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (error) {
          setErrorMsg('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
          setLoading(false);
          return;
        }

        const loggedEmail = (data.user?.email || '').toLowerCase();
        const isAdminEmail =
          loggedEmail === SITE_CONFIG.adminEmail.toLowerCase();

        if (data.user) {
          const { data: existingProfile } = await supabase
            .from('profiles')
            .select('role, full_name, phone')
            .eq('id', data.user.id)
            .maybeSingle();

          const preservedRole =
            existingProfile?.role === 'admin' ||
            existingProfile?.role === 'driver'
              ? existingProfile.role
              : 'customer';

          await supabase.from('profiles').upsert(
            {
              id: data.user.id,
              email: loggedEmail,
              full_name:
                existingProfile?.full_name ||
                (data.user.user_metadata?.full_name as string | undefined) ||
                loggedEmail.split('@')[0],
              role: preservedRole,
            },
            { onConflict: 'id' },
          );

          // لو حساب قديم بدون رقم موبايل ومش أدمن، نطلب رقمه فوراً
          if (!existingProfile?.phone && !isAdminEmail) {
            setUserId(data.user.id);
            setUserFirstName(
              (existingProfile?.full_name || '').trim().split(/\s+/)[0] || '',
            );
            setMode('complete-phone');
            setLoading(false);
            return;
          }
        }

        router.refresh();
        if (isAdminEmail) {
          router.push('/admin');
        } else if (nextPath) {
          router.push(nextPath);
        } else {
          router.push('/');
        }
      } else {
        const phoneCheck = validateEgyptianPhone(phone);
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback${
              nextPath ? `?next=${encodeURIComponent(nextPath)}` : ''
            }`,
            data: {
              full_name: fullName.trim(),
              phone: phoneCheck.normalized,
            },
          },
        });

        if (error) {
          setErrorMsg(
            'تعذر إنشاء الحساب حالياً. قد يكون البريد مسجلاً مسبقاً أو البيانات غير مكتملة.',
          );
          setLoading(false);
          return;
        }

        if (data.session && data.user) {
          await supabase.from('profiles').upsert(
            {
              id: data.user.id,
              email: cleanEmail,
              full_name: fullName.trim(),
              phone: phoneCheck.normalized,
              role: 'customer',
            },
            { onConflict: 'id' },
          );

          router.refresh();
          if (nextPath) {
            router.push(nextPath);
          } else {
            router.push('/');
          }
        } else {
          setInfoMsg(
            'تم إرسال رابط تأكيد إلى بريدك الإلكتروني. فعّل الحساب أولاً ثم سجل دخولك.',
          );
        }
      }
    } catch {
      setErrorMsg('حدث خطأ غير متوقع أثناء الاتصال. حاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }

  const isPasswordReady =
    mode === 'complete-phone'
      ? validateEgyptianPhone(phone).isValid
      : password.length >= 6;

  return (
    <div className='relative w-full max-w-[370px] sm:max-w-[420px] mx-auto px-2.5 sm:px-0 py-3 sm:py-6'>
      {/* Soft Blue & Emerald Aura behind Card */}
      <div
        aria-hidden='true'
        className='pointer-events-none absolute -inset-2 rounded-[28px] bg-gradient-to-tr from-blue-500/15 via-emerald-500/10 to-rose-500/10 blur-2xl'
      />

      <div className='relative rounded-2xl sm:rounded-3xl bg-slate-900/95 border border-slate-700/70 p-3.5 sm:p-6 shadow-[0_20px_50px_rgba(2,6,23,0.65)] space-y-3 sm:space-y-4 transition-all duration-300'>
        {/* Animated Big Lock Icon Header */}
        <div className='flex flex-col items-center text-center space-y-1.5'>
          <div className='relative flex items-center justify-center'>
            <span
              aria-hidden='true'
              className={`absolute h-14 w-14 sm:h-16 sm:w-16 rounded-full blur-md transition-colors duration-500 animate-pulse [animation-duration:4s] ${
                isPasswordReady ? 'bg-emerald-500/20' : 'bg-blue-500/15'
              }`}
            />
            <div
              className={`relative h-12 w-12 sm:h-14 sm:w-14 rounded-2xl border flex items-center justify-center shadow-lg transition-all duration-300 hover:scale-105 hover:-rotate-3 ${
                isPasswordReady
                  ? 'bg-gradient-to-br from-emerald-500/20 to-blue-500/20 border-emerald-400/40 text-emerald-300'
                  : 'bg-gradient-to-br from-blue-500/20 to-emerald-500/15 border-blue-400/35 text-blue-300'
              }`}
            >
              {mode === 'complete-phone' ? (
                <Phone className='w-6 h-6 sm:w-7 sm:h-7' />
              ) : isPasswordReady ? (
                <Unlock className='w-6 h-6 sm:w-7 sm:h-7 transition-transform duration-300 scale-105' />
              ) : (
                <Lock className='w-6 h-6 sm:w-7 sm:h-7 animate-bounce [animation-duration:2.4s]' />
              )}
            </div>
          </div>

          <div className='space-y-1 pt-0.5'>
            <h1 className='text-lg sm:text-xl font-extrabold tracking-tight text-white'>
              {mode === 'complete-phone'
                ? userFirstName
                  ? `أهلاً يا ${userFirstName} 👋`
                  : 'خطوة أخيرة لتفعيل حسابك'
                : mode === 'signin'
                  ? 'Login'
                  : 'Create Account'}
            </h1>
            <p
              dir='rtl'
              className='text-[11px] sm:text-xs text-slate-300 leading-relaxed text-center px-1'
            >
              {mode === 'complete-phone' ? (
                <>
                  أضف{' '}
                  <span className='text-emerald-300 font-semibold'>
                    رقم موبايلك المصري
                  </span>{' '}
                  ليتمكن السائق من التواصل معك وتأكيد مشاويرك بسهولة.
                </>
              ) : (
                <>
                  احجز مشاويرك بسهولة وتابع{' '}
                  <span className='text-blue-300 font-semibold'>كل رحلاتك</span>{' '}
                  و
                  <span className='text-emerald-300 font-semibold'>
                    تحليلاتك
                  </span>{' '}
                  من بروفايل واحد.
                </>
              )}
            </p>
          </div>
        </div>

        {/* Alerts */}
        {isUnauthorized ? (
          <div className='p-2.5 rounded-xl bg-rose-950/85 border border-rose-500/35 text-rose-200 text-[11px] sm:text-xs flex items-center gap-2'>
            <ShieldAlert className='w-4 h-4 text-rose-400 shrink-0' />
            <span>هذه الصفحة مخصصة لحساب الإدارة المعتمد فقط.</span>
          </div>
        ) : null}

        {errorMsg ? (
          <div className='p-2.5 rounded-xl bg-rose-950/85 border border-rose-500/35 text-rose-200 text-[11px] sm:text-xs flex items-center gap-2'>
            <ShieldAlert className='w-4 h-4 text-rose-400 shrink-0' />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {infoMsg ? (
          <div className='p-2.5 rounded-xl bg-emerald-950/85 border border-emerald-500/35 text-emerald-200 text-[11px] sm:text-xs flex items-center gap-2'>
            <CheckCircle2 className='w-4 h-4 text-emerald-400 shrink-0' />
            <span>{infoMsg}</span>
          </div>
        ) : null}

        {mode === 'complete-phone' ? (
          <form onSubmit={handleSubmit} noValidate className='space-y-3 pt-1'>
            <div className='space-y-1'>
              <label
                dir='rtl'
                className='block text-[11px] sm:text-xs font-semibold text-slate-300'
              >
                رقم الموبايل (11 رقم)
              </label>
              <div className='relative'>
                <Phone className='w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400/80 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none' />
                <input
                  type='tel'
                  inputMode='numeric'
                  maxLength={11}
                  dir='ltr'
                  autoFocus
                  value={phone}
                  onChange={(e) => handleFieldChange('phone', e.target.value)}
                  onBlur={() => handleFieldBlur('phone')}
                  placeholder='010xxxxxxxx'
                  aria-invalid={Boolean(fieldErrors.phone)}
                  className={`w-full pl-8 pr-3 py-2 sm:py-2.5 rounded-xl bg-slate-950/75 border text-white placeholder:text-slate-500 text-xs sm:text-sm text-left focus:outline-none transition-all ${
                    fieldErrors.phone
                      ? 'border-rose-500/80 focus:border-rose-400 focus:ring-2 focus:ring-rose-500/20'
                      : 'border-slate-700/80 hover:border-slate-600 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20'
                  }`}
                />
              </div>
              {fieldErrors.phone ? (
                <p dir='rtl' className='text-[11px] text-rose-300 font-medium'>
                  {fieldErrors.phone}
                </p>
              ) : null}
            </div>

            <button
              type='submit'
              disabled={loading}
              className='w-full py-2 sm:py-2.5 px-4 rounded-xl font-extrabold text-xs sm:text-sm text-white disabled:opacity-50 transition-all duration-200 active:scale-[0.98] cursor-pointer shadow-md bg-gradient-to-r from-emerald-600 to-blue-600 hover:from-emerald-500 hover:to-blue-500'
            >
              {loading ? 'جاري الحفظ...' : 'حفظ الرقم والمتابعة'}
            </button>

            <button
              type='button'
              onClick={handleSignOutSwitchAccount}
              disabled={loading}
              className='w-full py-1.5 px-3 rounded-lg text-[11px] font-semibold text-slate-400 hover:text-rose-300 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer'
            >
              <LogOut className='w-3.5 h-3.5' />
              <span>تسجيل الخروج أو استخدام حساب آخر</span>
            </button>
          </form>
        ) : (
          <>
            {/* Google Quick Sign-In */}
            <button
              type='button'
              dir='ltr'
              onClick={handleGoogleLogin}
              disabled={googleLoading || loading}
              className='group relative overflow-hidden w-full py-2 sm:py-2.5 px-3 sm:px-3.5 rounded-xl bg-gradient-to-r from-blue-600/30 via-slate-800/95 to-emerald-600/30 hover:from-blue-600/35 hover:via-slate-800 hover:to-emerald-600/35 border border-emerald-400/50 hover:border-emerald-400/75 text-white disabled:opacity-50 font-bold text-xs sm:text-[13px] flex items-center justify-between gap-2 transition-all duration-300 active:scale-[0.98] cursor-pointer shadow-[0_6px_20px_rgba(16,185,129,0.14)]'
            >
              <span
                aria-hidden='true'
                className='pointer-events-none absolute -inset-x-6 inset-y-0 bg-gradient-to-r from-blue-400/10 via-emerald-400/15 to-blue-400/10'
              />

              <span className='relative flex items-center gap-2 min-w-0 text-left'>
                <span className='w-5 h-5 sm:w-[22px] sm:h-[22px] rounded-md bg-gradient-to-tr from-blue-500 via-cyan-400 to-emerald-400 text-slate-950 text-[11px] font-black flex items-center justify-center shrink-0 shadow-sm ring-1 ring-white/25 scale-105 transition-transform duration-300 group-hover:scale-110'>
                  G
                </span>
                <span className='truncate text-white tracking-wide'>
                  {googleLoading ? 'Connecting...' : 'Continue with Google'}
                </span>
              </span>

              <span className='relative flex items-center justify-center w-5 h-5 sm:w-[22px] sm:h-[22px] rounded-md bg-emerald-400/15 border border-emerald-400/35 shrink-0'>
                <ArrowRight className='w-3.5 h-3.5 text-emerald-300 animate-pulse' />
              </span>
            </button>

            {/* Divider */}
            <div className='relative flex items-center justify-center text-[10px] sm:text-[11px] font-semibold text-slate-400'>
              <span className='w-full border-t border-slate-700/70' />
              <span className='px-2.5 bg-slate-900 text-slate-400 rounded-full shrink-0'>
                OR
              </span>
              <span className='w-full border-t border-slate-700/70' />
            </div>

            {/* Mode Switcher */}
            <div className='grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950/80 border border-slate-800'>
              <button
                type='button'
                onClick={() => switchMode('signin')}
                className={`py-1.5 px-2 rounded-lg text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 transition-all duration-200 cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <LogIn className='w-3.5 h-3.5 shrink-0' />
                <span>Login</span>
              </button>

              <button
                type='button'
                onClick={() => switchMode('signup')}
                className={`py-1.5 px-2 rounded-lg text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 transition-all duration-200 cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <UserPlus className='w-3.5 h-3.5 shrink-0' />
                <span>Register</span>
              </button>
            </div>

            {/* Form */}
            <form
              onSubmit={handleSubmit}
              noValidate
              className='space-y-2.5 sm:space-y-3.5'
            >
              {mode === 'signup' ? (
                <div className='space-y-2.5 sm:space-y-3'>
                  <div className='space-y-1'>
                    <label className='block text-[11px] sm:text-xs font-semibold text-slate-300'>
                      الاسم الكامل
                    </label>
                    <div className='relative'>
                      <User className='w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400/80 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none' />
                      <input
                        type='text'
                        value={fullName}
                        onChange={(e) =>
                          handleFieldChange('fullName', e.target.value)
                        }
                        onBlur={() => handleFieldBlur('fullName')}
                        placeholder='اكتب اسمك الثلاثي'
                        aria-invalid={Boolean(fieldErrors.fullName)}
                        className={`w-full pr-8 pl-3 py-2 sm:py-2.5 rounded-xl bg-slate-950/75 border text-white placeholder:text-slate-500 text-xs sm:text-sm focus:outline-none transition-all ${
                          fieldErrors.fullName
                            ? 'border-rose-500/80 focus:border-rose-400 focus:ring-2 focus:ring-rose-500/20'
                            : 'border-slate-700/80 hover:border-slate-600 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20'
                        }`}
                      />
                    </div>
                    {fieldErrors.fullName ? (
                      <p className='text-[11px] text-rose-300 font-medium'>
                        {fieldErrors.fullName}
                      </p>
                    ) : null}
                  </div>

                  <div className='space-y-1'>
                    <label className='block text-[11px] sm:text-xs font-semibold text-slate-300'>
                      رقم الموبايل (11 رقم)
                    </label>
                    <div className='relative'>
                      <Phone className='w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400/80 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none' />
                      <input
                        type='tel'
                        inputMode='numeric'
                        maxLength={11}
                        dir='ltr'
                        value={phone}
                        onChange={(e) =>
                          handleFieldChange('phone', e.target.value)
                        }
                        onBlur={() => handleFieldBlur('phone')}
                        placeholder='010xxxxxxxx'
                        aria-invalid={Boolean(fieldErrors.phone)}
                        className={`w-full pl-8 pr-3 py-2 sm:py-2.5 rounded-xl bg-slate-950/75 border text-white placeholder:text-slate-500 text-xs sm:text-sm text-left focus:outline-none transition-all ${
                          fieldErrors.phone
                            ? 'border-rose-500/80 focus:border-rose-400 focus:ring-2 focus:ring-rose-500/20'
                            : 'border-slate-700/80 hover:border-slate-600 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20'
                        }`}
                      />
                    </div>
                    {fieldErrors.phone ? (
                      <p className='text-[11px] text-rose-300 font-medium'>
                        {fieldErrors.phone}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}

              <div className='space-y-1'>
                <label className='block text-[11px] sm:text-xs font-semibold text-slate-300'>
                  Email
                </label>
                <div className='relative'>
                  <Mail className='w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-400/80 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none' />
                  <input
                    type='email'
                    dir='ltr'
                    value={email}
                    onChange={(e) => handleFieldChange('email', e.target.value)}
                    onBlur={() => handleFieldBlur('email')}
                    placeholder='name@example.com'
                    aria-invalid={Boolean(fieldErrors.email)}
                    className={`w-full pl-8 pr-3 py-2 sm:py-2.5 rounded-xl bg-slate-950/75 border text-white placeholder:text-slate-500 text-xs sm:text-sm text-left focus:outline-none transition-all ${
                      fieldErrors.email
                        ? 'border-rose-500/80 focus:border-rose-400 focus:ring-2 focus:ring-rose-500/20'
                        : 'border-slate-700/80 hover:border-slate-600 focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20'
                    }`}
                  />
                </div>
                {fieldErrors.email ? (
                  <p className='text-[11px] text-rose-300 font-medium'>
                    {fieldErrors.email}
                  </p>
                ) : null}
              </div>

              <div className='space-y-1'>
                <label className='block text-[11px] sm:text-xs font-semibold text-slate-300'>
                  Password
                </label>
                <div className='relative'>
                  <Lock className='w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-400/80 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none' />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    dir='ltr'
                    value={password}
                    onChange={(e) =>
                      handleFieldChange('password', e.target.value)
                    }
                    onBlur={() => handleFieldBlur('password')}
                    placeholder='••••••••'
                    aria-invalid={Boolean(fieldErrors.password)}
                    className={`w-full pl-9 pr-9 py-2 sm:py-2.5 rounded-xl bg-slate-950/75 border text-white placeholder:text-slate-500 text-xs sm:text-sm text-left focus:outline-none transition-all ${
                      fieldErrors.password
                        ? 'border-rose-500/80 focus:border-rose-400 focus:ring-2 focus:ring-rose-500/20'
                        : 'border-slate-700/80 hover:border-slate-600 focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20'
                    }`}
                  />
                  <button
                    type='button'
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'
                    }
                    title={
                      showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'
                    }
                    className='p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 absolute right-2 top-1/2 -translate-y-1/2 transition-colors cursor-pointer'
                  >
                    {showPassword ? (
                      <EyeOff className='w-4 h-4' />
                    ) : (
                      <Eye className='w-4 h-4' />
                    )}
                  </button>
                </div>
                {fieldErrors.password ? (
                  <p className='text-[11px] text-rose-300 font-medium'>
                    {fieldErrors.password}
                  </p>
                ) : null}
              </div>

              <button
                type='submit'
                disabled={loading || googleLoading}
                className={`w-full py-2 sm:py-2.5 px-4 rounded-xl font-extrabold text-xs sm:text-sm text-white disabled:opacity-50 transition-all duration-200 active:scale-[0.98] cursor-pointer shadow-md ${
                  mode === 'signin'
                    ? 'bg-gradient-to-r from-blue-600 to-emerald-600 hover:from-blue-500 hover:to-emerald-500'
                    : 'bg-gradient-to-r from-emerald-600 to-blue-600 hover:from-emerald-500 hover:to-blue-500'
                }`}
              >
                {loading
                  ? 'Loading...'
                  : mode === 'signin'
                    ? 'Login'
                    : 'Create Account'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className='w-full max-w-[370px] sm:max-w-[420px] mx-auto px-2.5 sm:px-0 py-6'>
          <div className='rounded-2xl sm:rounded-3xl bg-slate-900/95 border border-slate-700/70 p-6 text-center text-slate-300 text-xs sm:text-sm animate-pulse'>
            Loading...
          </div>
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
