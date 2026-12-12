'use client';

import { useEffect, useState } from 'react';
import {
  Search,
  Ban,
  CheckCircle2,
  UserCheck,
  ShieldAlert,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface CustomerProfileRow {
  id: string;
  full_name: string | null;
  phone: string | null;
  email?: string | null;
  role: string;
  is_banned?: boolean | null;
  ban_reason?: string | null;
  created_at: string;
}

export default function AdminCustomersPage() {
  const [profiles, setProfiles] = useState<CustomerProfileRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [banReasons, setBanReasons] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function loadCustomers() {
    setLoading(true);
    const supabase = createClient();
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    const list = (data as CustomerProfileRow[]) || [];
    setProfiles(list);
    const nextReasons: Record<string, string> = {};
    for (const p of list) {
      nextReasons[p.id] = p.ban_reason || '';
    }
    setBanReasons(nextReasons);
    setLoading(false);
  }

  useEffect(() => {
    loadCustomers();
  }, []);

  async function handleToggleBan(profile: CustomerProfileRow) {
    setBusyId(profile.id);
    setStatusMsg(null);
    const supabase = createClient();
    const nextBanned = !Boolean(profile.is_banned);
    const reason = (banReasons[profile.id] || '').trim();

    const { error } = await supabase
      .from('profiles')
      .update({
        is_banned: nextBanned,
        ban_reason: nextBanned ? reason || 'مخالفة شروط الاستخدام' : null,
      })
      .eq('id', profile.id);

    setBusyId(null);
    if (!error) {
      setStatusMsg(
        nextBanned
          ? `تم حظر الحساب (${profile.full_name || 'مستخدم'}) بنجاح.`
          : `تم فك الحظر عن (${profile.full_name || 'مستخدم'}).`,
      );
      loadCustomers();
    } else {
      setStatusMsg('تعذر تحديث حالة الحظر؛ تأكد من صلاحيات الأدمن.');
    }
  }

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredProfiles = profiles.filter((p) => {
    if (!normalizedSearch) return true;
    const nameMatch = (p.full_name || '')
      .toLowerCase()
      .includes(normalizedSearch);
    const phoneMatch = (p.phone || '').toLowerCase().includes(normalizedSearch);
    const emailMatch = (p.email || '').toLowerCase().includes(normalizedSearch);
    const idMatch = p.id.toLowerCase().includes(normalizedSearch);
    return nameMatch || phoneMatch || emailMatch || idMatch;
  });

  return (
    <div className='space-y-5'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-xl font-extrabold text-white'>
            إدارة وبحث العملاء
          </h1>
          <p className='text-xs text-slate-300'>
            البحث السريع في بروفايلات المستخدمين، مراجعة بياناتهم، وحظر الحسابات
            المسيئة.
          </p>
        </div>

        {statusMsg ? (
          <span className='px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs font-bold'>
            {statusMsg}
          </span>
        ) : null}
      </div>

      {/* شريط البحث السريع */}
      <div className='rounded-2xl glass-panel p-4 flex items-center gap-3'>
        <Search className='w-4 h-4 text-slate-400 shrink-0' />
        <input
          type='text'
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder='ابحث بالاسم أو رقم الهاتف أو البريد الإلكتروني...'
          className='w-full bg-transparent text-xs sm:text-sm text-white placeholder-slate-400 outline-none'
        />
      </div>

      {loading ? (
        <div className='rounded-2xl glass-panel p-6 text-xs text-slate-300'>
          جاري تحميل بيانات العملاء...
        </div>
      ) : filteredProfiles.length === 0 ? (
        <div className='rounded-2xl glass-panel p-6 text-xs text-slate-400'>
          لا توجد حسابات مطابقة لعبارة البحث.
        </div>
      ) : (
        <div className='space-y-3'>
          {filteredProfiles.map((p) => {
            const banned = Boolean(p.is_banned);
            return (
              <div
                key={p.id}
                className={`rounded-2xl glass-panel p-4 border space-y-3 text-xs ${
                  banned
                    ? 'border-rose-500/40 bg-rose-950/15'
                    : 'border-slate-400/15'
                }`}
              >
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <div className='space-y-0.5'>
                    <div className='flex items-center gap-2'>
                      <span className='text-sm font-extrabold text-white'>
                        {p.full_name || 'مستخدم بدون اسم'}
                      </span>
                      <span
                        dir='ltr'
                        className='px-2 py-0.5 rounded-md bg-white/10 text-slate-200 font-bold uppercase text-[10px]'
                      >
                        {p.role || 'customer'}
                      </span>
                      {banned ? (
                        <span className='px-2 py-0.5 rounded-md bg-rose-600/30 border border-rose-500/40 text-rose-200 font-bold inline-flex items-center gap-1'>
                          <ShieldAlert className='w-3 h-3' /> محظور
                        </span>
                      ) : (
                        <span className='px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-bold inline-flex items-center gap-1'>
                          <UserCheck className='w-3 h-3' /> نشط
                        </span>
                      )}
                    </div>
                    <p className='text-slate-300'>
                      الهاتف: <strong dir='ltr'>{p.phone || '—'}</strong>
                      {p.email ? ` • البريد: ${p.email}` : ''} • الانضمام:{' '}
                      {new Date(p.created_at).toLocaleDateString('ar-EG')}
                    </p>
                  </div>

                  <button
                    type='button'
                    disabled={busyId === p.id}
                    onClick={() => handleToggleBan(p)}
                    className={`px-3.5 py-2 rounded-xl font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                      banned
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        : 'bg-rose-600 hover:bg-rose-500 text-white'
                    }`}
                  >
                    {banned ? (
                      <>
                        <CheckCircle2 className='w-3.5 h-3.5' />
                        <span>فك الحظر</span>
                      </>
                    ) : (
                      <>
                        <Ban className='w-3.5 h-3.5' />
                        <span>حظر كامل</span>
                      </>
                    )}
                  </button>
                </div>

                <div className='flex flex-wrap items-center gap-2'>
                  <input
                    type='text'
                    value={banReasons[p.id] || ''}
                    onChange={(e) =>
                      setBanReasons((prev) => ({
                        ...prev,
                        [p.id]: e.target.value,
                      }))
                    }
                    placeholder='سبب الحظر أو ملاحظة إدارية على العميل...'
                    className='flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white'
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
