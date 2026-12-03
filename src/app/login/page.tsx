'use client';

import { Suspense, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, Mail, User, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { validateEgyptianPhone } from '@/lib/validators';
import { SITE_CONFIG } from '../config/site';

function getSafeNextPath(rawNext: string | null): string | null {
  if (!rawNext) return null;
  if (!rawNext.startsWith('/') || rawNext.startsWith('//')) return null;
  return rawNext;
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isUnauthorized = searchParams.get('unauthorized') === '1';
  const nextPath = getSafeNextPath(searchParams.get('next'));

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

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
        setErrorMsg('تعذر بدء تسجيل الدخول عبر Google. تحقق من الإعدادات.');
        setGoogleLoading(false);
      }
    } catch {
      setErrorMsg('حدث خطأ أثناء الاتصال بخدمة Google.');
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || password.length < 6) {
      setErrorMsg('أدخل بريداً إلكترونياً صحيحاً وكلمة مرور لا تقل عن 6 أحرف.');
      return;
    }

    if (mode === 'signup') {
      if (fullName.trim().length < 3) {
        setErrorMsg('أدخل الاسم الثلاثي بشكل واضح.');
        return;
      }
      const phoneCheck = validateEgyptianPhone(phone);
      if (!phoneCheck.isValid) {
        setErrorMsg(phoneCheck.error || 'رقم الهاتف غير صحيح.');
        return;
      }
    }

    setLoading(true);
    try {
      const supabase = createClient();

      if (mode === 'signin') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (error) {
          setErrorMsg('بيانات الدخول غير صحيحة أو الحساب غير مفعل بعد.');
          setLoading(false);
          return;
        }

        const loggedEmail = (data.user?.email || '').toLowerCase();
        const isAdmin = loggedEmail === SITE_CONFIG.adminEmail.toLowerCase();

        if (data.user) {
          await supabase.from('profiles').upsert(
            {
              id: data.user.id,
              email: loggedEmail,
              full_name:
                (data.user.user_metadata?.full_name as string | undefined) ||
                loggedEmail.split('@')[0],
              role: isAdmin ? 'admin' : 'customer',
            },
            { onConflict: 'id' },
          );
        }

        router.refresh();
        if (isAdmin) {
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
            'تعذر إنشاء الحساب حالياً. تأكد من صحة البيانات أو جرب بريداً آخر.',
          );
          setLoading(false);
          return;
        }

        if (data.session && data.user) {
          const isAdmin = cleanEmail === SITE_CONFIG.adminEmail.toLowerCase();
          await supabase.from('profiles').upsert(
            {
              id: data.user.id,
              email: cleanEmail,
              full_name: fullName.trim(),
              phone: phoneCheck.normalized,
              role: isAdmin ? 'admin' : 'customer',
            },
            { onConflict: 'id' },
          );
          router.refresh();
          if (isAdmin) {
            router.push('/admin');
          } else if (nextPath) {
            router.push(nextPath);
          } else {
            router.push('/');
          }
        } else {
          setInfoMsg(
            'تم إرسال رابط تأكيد إلى بريدك الإلكتروني. افتح بريدك واضغط الرابط لإكمال التفعيل.',
          );
        }
      }
    } catch {
      setErrorMsg('حدث خطأ غير متوقع أثناء الاتصال. حاول مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className='max-w-md mx-auto'>
      <div className='rounded-3xl glass-panel p-6 sm:p-8 shadow-xl space-y-6'>
        <div className='space-y-1.5 text-center'>
          <h1 className='text-2xl font-extrabold text-white'>
            {mode === 'signin' ? 'Login' : 'Create Account'}
          </h1>
          <p className='text-sm text-slate-300'>
            دخول سريع بحساب Google أو بالبريد الإلكتروني
          </p>
        </div>

        {isUnauthorized ? (
          <div className='p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs flex items-center gap-2'>
            <ShieldAlert className='w-4 h-4 shrink-0' />
            <span>هذه الصفحة مخصصة لحساب الإدارة المعتمد فقط.</span>
          </div>
        ) : null}

        {errorMsg ? (
          <div className='p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs'>
            {errorMsg}
          </div>
        ) : null}

        {infoMsg ? (
          <div className='p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs flex items-center gap-2'>
            <CheckCircle2 className='w-4 h-4 shrink-0' />
            <span>{infoMsg}</span>
          </div>
        ) : null}

        {/* زر الدخول السريع عبر Google */}
        <button
          type='button'
          onClick={handleGoogleLogin}
          disabled={googleLoading || loading}
          className='w-full py-3 px-4 rounded-xl bg-white text-slate-900 hover:bg-slate-100 disabled:opacity-60 font-extrabold text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-md'
        >
          <span className='w-5 h-5 rounded-full bg-slate-900 text-white text-xs font-black flex items-center justify-center'>
            G
          </span>
          <span>
            {googleLoading ? 'Connecting...' : 'Continue with Google'}
          </span>
        </button>

        <div className='relative flex items-center justify-center text-xs text-slate-400'>
          <span className='w-full border-t border-slate-400/20' />
          <span className='px-3 bg-[#242b42] rounded-full shrink-0'>OR</span>
          <span className='w-full border-t border-slate-400/20' />
        </div>

        {/* Switch Tabs */}
        <div className='grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-900/50 border border-slate-400/15'>
          <button
            type='button'
            onClick={() => setMode('signin')}
            className={`py-2 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
              mode === 'signin'
                ? 'bg-purple-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Login
          </button>
          <button
            type='button'
            onClick={() => setMode('signup')}
            className={`py-2 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
              mode === 'signup'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className='space-y-4'>
          {mode === 'signup' ? (
            <>
              <div className='space-y-1.5'>
                <label className='text-xs font-semibold text-slate-200'>
                  الاسم الكامل
                </label>
                <div className='relative'>
                  <User className='w-4 h-4 text-slate-400 absolute right-3.5 top-3.5' />
                  <input
                    type='text'
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder='اكتب اسمك الثلاثي'
                    className='w-full pr-10 pl-3.5 py-2.5 rounded-xl bg-slate-900/60 border border-slate-400/20 text-white text-sm focus:outline-none focus:border-purple-400'
                  />
                </div>
              </div>

              <div className='space-y-1.5'>
                <label className='text-xs font-semibold text-slate-200'>
                  رقم الموبايل (11 رقم)
                </label>
                <input
                  type='tel'
                  dir='ltr'
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder='010xxxxxxxx'
                  className='w-full px-3.5 py-2.5 rounded-xl bg-slate-900/60 border border-slate-400/20 text-white text-sm text-right focus:outline-none focus:border-purple-400'
                />
              </div>
            </>
          ) : null}

          <div className='space-y-1.5'>
            <label className='text-xs font-semibold text-slate-200'>
              Email
            </label>
            <div className='relative'>
              <Mail className='w-4 h-4 text-slate-400 absolute right-3.5 top-3.5' />
              <input
                type='email'
                dir='ltr'
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder='name@example.com'
                className='w-full pr-10 pl-3.5 py-2.5 rounded-xl bg-slate-900/60 border border-slate-400/20 text-white text-sm text-right focus:outline-none focus:border-blue-400'
              />
            </div>
          </div>

          <div className='space-y-1.5'>
            <label className='text-xs font-semibold text-slate-200'>
              Password
            </label>
            <div className='relative'>
              <Lock className='w-4 h-4 text-slate-400 absolute right-3.5 top-3.5' />
              <input
                type='password'
                dir='ltr'
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder='••••••••'
                className='w-full pr-10 pl-3.5 py-2.5 rounded-xl bg-slate-900/60 border border-slate-400/20 text-white text-sm text-right focus:outline-none focus:border-blue-400'
              />
            </div>
          </div>

          <button
            type='submit'
            disabled={loading || googleLoading}
            className='w-full py-3 rounded-xl font-bold text-white bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 disabled:opacity-60 transition-all cursor-pointer'
          >
            {loading
              ? 'Loading...'
              : mode === 'signin'
                ? 'Login'
                : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className='max-w-md mx-auto rounded-3xl glass-panel p-8 text-center text-slate-300 text-sm'>
          Loading...
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
