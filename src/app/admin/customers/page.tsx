'use client';
import { NiceSelect, type NiceSelectOption } from '@/components/NiceSelect';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  Ban,
  CheckCircle2,
  UserCheck,
  ShieldAlert,
  AlertTriangle,
  UserSquare2,
  RefreshCw,
  Users,
  Truck,
  BellRing,
  Send,
  X,
  MessageCircle,
  Calendar,
  Hash,
  Clock,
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
  warning_message?: string | null;
  warning_at?: string | null;
  strikes_count?: number | null;
  completed_rides_count?: number | null;
  created_at: string;
}
const pageSizeOptions: NiceSelectOption<string>[] = [
  { value: '10', label: '10 سجلات' },
  { value: '15', label: '15 سجل' },
  { value: '30', label: '30 سجل' },
  { value: '50', label: '50 سجل' },
];
type AdminCustomerFilter = 'all' | 'active' | 'banned' | 'warned' | 'drivers';

export default function AdminCustomersPage() {
  const [profiles, setProfiles] = useState<CustomerProfileRow[]>([]);
  const [driverUserIds, setDriverUserIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<AdminCustomerFilter>('all');
  const [loading, setLoading] = useState(true);

  const [banReasons, setBanReasons] = useState<Record<string, string>>({});
  const [warningOpenId, setWarningOpenId] = useState<string | null>(null);
  const [warningInputs, setWarningInputs] = useState<Record<string, string>>(
    {},
  );

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  async function loadCustomers() {
    setLoading(true);
    setErrorMsg(null);
    const supabase = createClient();

    const [{ data: profilesData, error: profErr }, { data: driversData }] =
      await Promise.all([
        supabase
          .from('profiles')
          .select(
            'id, full_name, phone, email, role, is_banned, ban_reason, warning_message, warning_at, strikes_count, completed_rides_count, created_at',
          )
          .order('created_at', { ascending: false })
          .limit(500),
        supabase.from('drivers').select('user_id'),
      ]);

    if (profErr) {
      setErrorMsg('تعذر تحميل قائمة العملاء؛ تأكد من صلاحيات الأدمن.');
      setLoading(false);
      return;
    }

    const list = (profilesData as CustomerProfileRow[]) || [];
    setProfiles(list);

    const dSet = new Set<string>();
    for (const d of driversData || []) {
      if (d.user_id) dSet.add(d.user_id);
    }
    setDriverUserIds(dSet);

    const nextReasons: Record<string, string> = {};
    const nextWarnings: Record<string, string> = {};
    for (const p of list) {
      nextReasons[p.id] = p.ban_reason || '';
      nextWarnings[p.id] = p.warning_message || '';
    }
    setBanReasons(nextReasons);
    setWarningInputs(nextWarnings);
    setLoading(false);
  }

  useEffect(() => {
    loadCustomers();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, activeFilter, pageSize]);

  async function handleToggleBan(profile: CustomerProfileRow) {
    setBusyId(profile.id);
    setStatusMsg(null);
    setErrorMsg(null);

    const supabase = createClient();
    const nextBanned = !Boolean(profile.is_banned);
    const reason = (banReasons[profile.id] || '').trim();

    const { error } = await supabase
      .from('profiles')
      .update({
        is_banned: nextBanned,
        ban_reason: nextBanned ? reason || 'مخالفة شروط الاستخدام' : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', profile.id);

    setBusyId(null);
    if (!error) {
      setStatusMsg(
        nextBanned
          ? `تم حظر الحساب (${profile.full_name || 'مستخدم'}) بنجاح وإيقاف صلاحياته.`
          : `تم فك الحظر عن (${profile.full_name || 'مستخدم'}) وإعادة تفعيل حسابه.`,
      );
      loadCustomers();
    } else {
      setErrorMsg('تعذر تحديث حالة الحظر؛ تأكد من صلاحيات الأدمن وسياسات RLS.');
    }
  }

  async function handleSendWarning(profile: CustomerProfileRow) {
    const message = (warningInputs[profile.id] || '').trim();
    if (!message) {
      setErrorMsg('اكتب نص التنبيه أولاً قبل الإرسال.');
      return;
    }

    setBusyId(profile.id);
    setStatusMsg(null);
    setErrorMsg(null);

    const supabase = createClient();
    const nextStrikes = Number(profile.strikes_count || 0) + 1;

    const { error } = await supabase
      .from('profiles')
      .update({
        warning_message: message,
        warning_at: new Date().toISOString(),
        strikes_count: nextStrikes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', profile.id);

    setBusyId(null);
    if (!error) {
      setStatusMsg(
        `تم إرسال التنبيه الإداري إلى (${profile.full_name || 'مستخدم'}) وسيظهر في بروفايله فوراً.`,
      );
      setWarningOpenId(null);
      loadCustomers();
    } else {
      setErrorMsg(
        'تعذر إرسال التنبيه؛ تأكد من تنفيذ كود SQL الخاص بأعمدة التنبيه.',
      );
    }
  }

  async function handleClearWarning(profile: CustomerProfileRow) {
    setBusyId(profile.id);
    setStatusMsg(null);
    setErrorMsg(null);

    const supabase = createClient();
    const { error } = await supabase
      .from('profiles')
      .update({
        warning_message: null,
        warning_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', profile.id);

    setBusyId(null);
    if (!error) {
      setStatusMsg(`تم مسح التنبيه عن (${profile.full_name || 'مستخدم'}).`);
      loadCustomers();
    } else {
      setErrorMsg('تعذر مسح التنبيه حالياً.');
    }
  }

  // إحصائيات حقيقية لبوكسات الفلتر
  const stats = useMemo(() => {
    const total = profiles.length;
    const banned = profiles.filter((p) => Boolean(p.is_banned)).length;
    const active = total - banned;
    const warned = profiles.filter((p) =>
      Boolean(p.warning_message?.trim()),
    ).length;
    const drivers = profiles.filter(
      (p) => p.role === 'driver' || driverUserIds.has(p.id),
    ).length;

    return { total, active, banned, warned, drivers };
  }, [profiles, driverUserIds]);

  const filterCards: {
    key: AdminCustomerFilter;
    label: string;
    count: number;
    icon: React.ReactNode;
    activeStyle: string;
  }[] = [
    {
      key: 'all',
      label: 'إجمالي الحسابات',
      count: stats.total,
      icon: <Users className='w-4 h-4 text-blue-400' />,
      activeStyle: 'border-blue-400/50 bg-blue-950/35 text-blue-200',
    },
    {
      key: 'active',
      label: 'حسابات نشطة',
      count: stats.active,
      icon: <UserCheck className='w-4 h-4 text-emerald-400' />,
      activeStyle: 'border-emerald-400/50 bg-emerald-950/35 text-emerald-200',
    },
    {
      key: 'banned',
      label: 'حسابات محظورة',
      count: stats.banned,
      icon: <ShieldAlert className='w-4 h-4 text-rose-400' />,
      activeStyle: 'border-rose-400/50 bg-rose-950/35 text-rose-200',
    },
    {
      key: 'warned',
      label: 'عليهم تنبيهات',
      count: stats.warned,
      icon: <BellRing className='w-4 h-4 text-amber-400' />,
      activeStyle: 'border-amber-400/50 bg-amber-950/35 text-amber-200',
    },
    {
      key: 'drivers',
      label: 'مسجلون كسائقين',
      count: stats.drivers,
      icon: <Truck className='w-4 h-4 text-cyan-400' />,
      activeStyle: 'border-cyan-400/50 bg-cyan-950/35 text-cyan-200',
    },
  ];

  // الفلترة والبحث الشامل
  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return profiles.filter((p) => {
      const banned = Boolean(p.is_banned);
      const hasWarning = Boolean(p.warning_message?.trim());
      const isDriver = p.role === 'driver' || driverUserIds.has(p.id);

      if (activeFilter === 'active' && banned) return false;
      if (activeFilter === 'banned' && !banned) return false;
      if (activeFilter === 'warned' && !hasWarning) return false;
      if (activeFilter === 'drivers' && !isDriver) return false;

      if (!q) return true;

      return (
        (p.full_name || '').toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q) ||
        (p.email || '').toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.role || '').toLowerCase().includes(q) ||
        (p.ban_reason || '').toLowerCase().includes(q) ||
        (p.warning_message || '').toLowerCase().includes(q)
      );
    });
  }, [profiles, driverUserIds, activeFilter, searchQuery]);

  // حسابات الباجينيشن العلوي
  const totalItems = filteredProfiles.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const paginatedProfiles = filteredProfiles.slice(startIndex, endIndex);

  const visiblePageNumbers = useMemo(() => {
    const maxButtons = 5;
    const half = Math.floor(maxButtons / 2);
    let start = Math.max(1, safePage - half);
    const end = Math.min(totalPages, start + maxButtons - 1);
    start = Math.max(1, end - maxButtons + 1);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  }, [safePage, totalPages]);

  return (
    <div className='space-y-5'>
      {/* الهيدر الرئيسي */}
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-xl sm:text-2xl font-extrabold text-white'>
            إدارة وبحث العملاء والسائقين
          </h1>
          <p className='text-xs text-slate-300 mt-0.5'>
            متابعة شاملة لجميع الحسابات، معاينة البروفايل الكامل، إرسال
            التنبيهات الإدارية، وتنفيذ الحظر الفوري.
          </p>
        </div>

        <button
          type='button'
          onClick={loadCustomers}
          disabled={loading}
          className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition'
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
          />
          <span>تحديث البيانات</span>
        </button>
      </div>

      {/* رسائل الحالة */}
      {statusMsg ? (
        <div className='px-4 py-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold flex items-center gap-2'>
          <CheckCircle2 className='w-4 h-4 text-emerald-400 shrink-0' />
          <span>{statusMsg}</span>
        </div>
      ) : null}

      {errorMsg ? (
        <div className='px-4 py-3 rounded-2xl bg-rose-500/15 border border-rose-400/35 text-rose-200 text-xs font-bold flex items-center gap-2'>
          <ShieldAlert className='w-4 h-4 text-rose-400 shrink-0' />
          <span>{errorMsg}</span>
        </div>
      ) : null}
      {/* ====================== */}
      {/* ====================== */}
      {/* ====================== */}
      {/* ====================== */}
      {/* ====================== */}
      {/* ====================== */}

      {/* بوكسات الإحصائيات والفلاتر الحقيقية */}
      <div className='grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 sm:gap-2.5'>
        {filterCards.map((card) => {
          const isSelected = activeFilter === card.key;
          return (
            <button
              key={card.key}
              type='button'
              onClick={() => setActiveFilter(card.key)}
              className={`p-2 sm:p-3.5 rounded-xl sm:rounded-2xl border text-right transition cursor-pointer min-w-0 ${
                isSelected
                  ? `${card.activeStyle} ring-2 ring-white/30 scale-[1.01]`
                  : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className='flex items-center justify-between gap-1 mb-1 sm:mb-1.5'>
                <span className='shrink-0 scale-90 sm:scale-100 origin-right'>
                  {card.icon}
                </span>
                <span className='text-sm sm:text-lg font-black tabular-nums text-white'>
                  {card.count}
                </span>
              </div>
              <span className='text-[10px] sm:text-xs font-bold block truncate'>
                {card.label}
              </span>
            </button>
          );
        })}
      </div>
      {/* ====================== */}
      {/* ====================== */}
      {/* ====================== */}
      {/* ====================== */}
      {/* ====================== */}
      {/* ====================== */}
      {/* ====================== */}
      {/* ====================== */}
      {/* ====================== */}
      {/* حاوية السجل: سيرش بار + باجينيشن علوي + سكرول داخلي للسجلات */}
      <section className='rounded-3xl glass-panel p-4 sm:p-5 border border-slate-400/20 bg-slate-950/85 space-y-4 shadow-2xl'>
        {/* شريط البحث الشامل */}
        <div className='flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5'>
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          <div className='relative flex-1 min-w-0'>
            <Search className='w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-400 absolute right-3 sm:right-3.5 top-1/2 -translate-y-1/2 pointer-events-none' />
            <input
              type='text'
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              title='ابحث بالاسم، رقم الهاتف، البريد الإلكتروني، معرف الحساب ID، سبب الحظر أو نص التنبيه...'
              placeholder='ابحث بالاسم، رقم الهاتف، البريد الإلكتروني، معرف الحساب ID، سبب الحظر أو نص التنبيه...'
              className='w-full pr-8 sm:pr-10 pl-8 py-2 sm:py-2.5 rounded-xl sm:rounded-2xl bg-slate-900/95 border border-slate-700/90 focus:border-cyan-400 text-xs sm:text-sm text-white placeholder:text-[8px] sm:placeholder:text-xs placeholder:text-slate-400 placeholder:tracking-tight outline-none transition'
            />
            {searchQuery ? (
              <button
                type='button'
                onClick={() => setSearchQuery('')}
                title='مسح البحث'
                className='absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer'
              >
                <X className='w-4 h-4' />
              </button>
            ) : null}
          </div>
          {/* === */}
          {/* === */}
          {/* === */}
          {/* === */}
          {/* === */}
          {/* === */}
          <div className='flex items-center gap-2 text-xs'>
            <span className='text-slate-400 whitespace-nowrap'>عرض:</span>
            <div className='w-28 shrink-0'>
              <NiceSelect<string>
                value={String(pageSize)}
                onChange={(val) => {
                  setPageSize(Number(val));
                  setCurrentPage(1);
                }}
                options={pageSizeOptions}
                title='عدد السجلات في الصفحة'
                placeholder='العدد...'
                searchable={false}
                className='block w-full'
                buttonClassName='w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-bold outline-none cursor-pointer'
                align='right'
              />
            </div>
          </div>
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
        </div>

        {/* الباجينيشن العلوي بالكامل فوق السجل */}
        {!loading && totalItems > 0 ? (
          <div className='flex flex-wrap items-center justify-between gap-3 py-2.5 px-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 text-xs'>
            <div className='flex items-center gap-2 text-slate-300 font-bold tabular-nums'>
              <span className='w-2 h-2 rounded-full bg-emerald-400 inline-block' />
              <span>
                عرض {startIndex + 1} – {endIndex} من أصل {totalItems} عميل
              </span>
              <span className='text-slate-500'>|</span>
              <span className='text-cyan-300'>
                صفحة {safePage} من {totalPages}
              </span>
            </div>

            <div className='flex items-center gap-1.5'>
              <button
                type='button'
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className='px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700 text-white font-bold cursor-pointer transition'
              >
                السابق
              </button>

              <div dir='ltr' className='flex items-center gap-1'>
                {visiblePageNumbers.map((num) => (
                  <button
                    key={num}
                    type='button'
                    onClick={() => setCurrentPage(num)}
                    className={`min-w-[30px] h-7 px-2 rounded-lg font-extrabold text-xs cursor-pointer transition tabular-nums ${
                      num === safePage
                        ? 'bg-gradient-to-r from-blue-500 to-emerald-500 text-slate-950 shadow-sm'
                        : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700/80'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>

              <button
                type='button'
                disabled={safePage >= totalPages}
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                className='px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700 text-white font-bold cursor-pointer transition'
              >
                التالي
              </button>
            </div>
          </div>
        ) : null}
        {/* === */}
        {/* === */}
        {/* === */}
        {/* === */}
        {/* === */}
        {/* === */}
        {/* منطقة السجلات محكومة بسكرول بار داخلي */}
        {loading ? (
          <div className='p-6 text-center text-xs text-slate-300'>
            جاري تحميل سجلات العملاء...
          </div>
        ) : paginatedProfiles.length === 0 ? (
          <div className='p-6 text-center text-xs text-slate-400'>
            لا توجد حسابات مطابقة لخيارات البحث أو الفلتر الحالي.
          </div>
        ) : (
          <div className='max-h-[38vh] sm:max-h-[420px] overflow-y-auto overscroll-contain pl-1 sm:pl-1.5 pr-0.5 space-y-2 rounded-xl [scrollbar-width:thin] [scrollbar-color:#38bdf8_transparent] [&::-webkit-scrollbar]:w-[3px] sm:[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-cyan-400/75 hover:[&::-webkit-scrollbar-thumb]:bg-cyan-300'>
            {paginatedProfiles.map((p) => {
              const banned = Boolean(p.is_banned);
              const hasWarning = Boolean(p.warning_message?.trim());
              const isDriver = p.role === 'driver' || driverUserIds.has(p.id);
              const isWarningEditorOpen = warningOpenId === p.id;
              const cleanPhoneForWa = (p.phone || '').replace(/\D/g, '');
              const customerWaUrl =
                cleanPhoneForWa.length >= 10
                  ? `https://wa.me/2${cleanPhoneForWa.replace(/^0/, '0')}`
                  : null;

              return (
                <div
                  key={p.id}
                  className={`rounded-xl p-2.5 sm:p-3.5 border space-y-2 text-xs transition ${
                    banned
                      ? 'border-rose-500/45 bg-rose-950/20'
                      : hasWarning
                        ? 'border-amber-500/40 bg-amber-950/15'
                        : 'border-slate-800 bg-slate-900/85 hover:border-slate-700'
                  }`}
                >
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* ==== */}
                  {/* الصف العلوي: البيانات الأساسية + أزرار التحكم */}
                  <div className='flex flex-col lg:flex-row lg:items-center justify-between gap-3'>
                    <div className='space-y-1.5'>
                      <div className='flex flex-wrap items-center gap-2'>
                        <span className='text-sm sm:text-base font-extrabold text-white'>
                          {p.full_name || 'مستخدم بدون اسم'}
                        </span>

                        <span
                          dir='ltr'
                          className='px-2 py-0.5 rounded-md bg-white/10 text-slate-200 font-bold uppercase text-[10px]'
                        >
                          {p.role || 'customer'}
                        </span>

                        {isDriver ? (
                          <span className='px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 font-bold text-[10px] inline-flex items-center gap-1'>
                            <Truck className='w-3 h-3' /> سائق
                          </span>
                        ) : null}

                        {banned ? (
                          <span className='px-2 py-0.5 rounded-md bg-rose-600/30 border border-rose-500/45 text-rose-200 font-bold inline-flex items-center gap-1'>
                            <ShieldAlert className='w-3 h-3' /> محظور
                          </span>
                        ) : (
                          <span className='px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-bold inline-flex items-center gap-1'>
                            <UserCheck className='w-3 h-3' /> نشط
                          </span>
                        )}

                        {hasWarning ? (
                          <span className='px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-200 font-bold inline-flex items-center gap-1'>
                            <AlertTriangle className='w-3 h-3' /> عليه تنبيه
                            {(p.strikes_count || 0) > 0
                              ? ` (${p.strikes_count})`
                              : ''}
                          </span>
                        ) : null}
                      </div>

                      {/* تفاصيل الاتصال وتاريخ الانضمام والـ ID */}
                      <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-300'>
                        <span>
                          الهاتف:{' '}
                          <strong dir='ltr' className='text-white'>
                            {p.phone || 'غير مسجل'}
                          </strong>
                        </span>

                        {customerWaUrl ? (
                          <a
                            href={customerWaUrl}
                            target='_blank'
                            rel='noopener noreferrer'
                            className='text-emerald-400 hover:text-emerald-300 font-bold inline-flex items-center gap-1 underline underline-offset-2'
                          >
                            <MessageCircle className='w-3 h-3' />
                            <span>واتساب العميل</span>
                          </a>
                        ) : null}

                        {p.email ? (
                          <span>
                            البريد:{' '}
                            <strong className='text-slate-200'>
                              {p.email}
                            </strong>
                          </span>
                        ) : null}
                        {/* ================== */}
                        {/* ================== */}
                        {/* ================== */}
                        {/* ================== */}
                        {/* ================== */}
                        {/* ================== */}
                        {/* ================== */}
                        {/* ================== */}
                        {/* ================== */}
                        {/* ================== */}
                        {(() => {
                          const joinedDate = new Date(p.created_at);
                          const isValidDate = !Number.isNaN(
                            joinedDate.getTime(),
                          );

                          const dateLabel = isValidDate
                            ? joinedDate.toLocaleDateString('ar-EG-u-nu-latn', {
                                weekday: 'short',
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })
                            : '--';

                          const timeLabel = isValidDate
                            ? joinedDate.toLocaleTimeString('en-US', {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true,
                              })
                            : '--:--';

                          return (
                            <div className='inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border text-[10px] tabular-nums whitespace-nowrap bg-slate-900/90 border-white/15'>
                              <span className='inline-flex items-center gap-1 font-bold text-sky-300'>
                                <Calendar className='w-3 h-3 shrink-0 text-sky-400' />
                                <span>انضم · {dateLabel}</span>
                              </span>

                              <span
                                className='h-2.5 w-px bg-white/15'
                                aria-hidden='true'
                              />

                              <span
                                dir='ltr'
                                className='inline-flex items-center gap-1 font-extrabold text-emerald-300'
                              >
                                <Clock className='w-3 h-3 shrink-0 opacity-85' />
                                <span>{timeLabel}</span>
                              </span>
                            </div>
                          );
                        })()}
                        {/* ============= */}
                        {/* ============= */}
                        {/* ============= */}
                        {/* ============= */}
                        {/* ============= */}
                        {/* ============= */}
                        {/* ============= */}
                        {/* ============= */}
                        {/* ============= */}
                        {/* ============= */}
                        {/* ============= */}
                        {/* ============= */}
                        {/* ============= */}
                        {/* ============= */}
                        <span
                          dir='ltr'
                          className='inline-flex items-center gap-1 text-[11px] text-slate-400 font-mono'
                        >
                          <Hash className='w-3 h-3' />
                          {p.id.slice(0, 8)}...
                        </span>
                      </div>
                    </div>

                    {/* أزرار الإجراءات: بيانات العميل الكاملة + تنبيه + حظر */}
                    <div className='flex flex-wrap items-center gap-2 shrink-0'>
                      {/* أيقونة / زرار بيانات العميل الكاملة (ينقل لصفحة البروفايل) */}
                      <Link
                        href={`/track?userId=${p.id}`}
                        title='عرض البروفايل الكامل وجميع بيانات وإحصائيات العميل'
                        className='px-3 py-2 rounded-xl bg-blue-600/25 hover:bg-blue-600/40 border border-blue-400/40 text-blue-100 font-extrabold inline-flex items-center gap-1.5 transition'
                      >
                        <UserSquare2 className='w-3.5 h-3.5 text-blue-300' />
                        <span>بيانات العميل</span>
                      </Link>

                      {/* أيقونة / زرار تنبيه العميل */}
                      <button
                        type='button'
                        disabled={busyId === p.id}
                        onClick={() =>
                          setWarningOpenId(isWarningEditorOpen ? null : p.id)
                        }
                        title='إرسال رسالة تنبيه وتحذير تظهر في بروفايل العميل'
                        className={`px-3 py-2 rounded-xl font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition border ${
                          hasWarning || isWarningEditorOpen
                            ? 'bg-amber-500/25 hover:bg-amber-500/35 border-amber-400/50 text-amber-200'
                            : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-amber-300'
                        }`}
                      >
                        <AlertTriangle className='w-3.5 h-3.5' />
                        <span>تنبيه</span>
                      </button>

                      {/* زرار الحظر / فك الحظر */}
                      <button
                        type='button'
                        disabled={busyId === p.id}
                        onClick={() => handleToggleBan(p)}
                        className={`px-3.5 py-2 rounded-xl font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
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
                  </div>

                  {/* عرض التنبيه الحالي المسجل على العميل إن وجد */}
                  {hasWarning && !isWarningEditorOpen ? (
                    <div className='p-2.5 rounded-xl bg-amber-950/50 border border-amber-500/35 text-amber-100 flex flex-wrap items-center justify-between gap-2'>
                      <div className='flex items-center gap-2'>
                        <AlertTriangle className='w-3.5 h-3.5 text-amber-400 shrink-0' />
                        <span>
                          <strong>التنبيه الحالي الظاهر للعميل:</strong>{' '}
                          {p.warning_message}
                        </span>
                      </div>
                      <button
                        type='button'
                        disabled={busyId === p.id}
                        onClick={() => handleClearWarning(p)}
                        className='px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-[11px] font-bold cursor-pointer'
                      >
                        إزالة التنبيه
                      </button>
                    </div>
                  ) : null}

                  {/* بوكس كتابة وإرسال التنبيه للعميل */}
                  {isWarningEditorOpen ? (
                    <div className='p-3.5 rounded-2xl bg-amber-950/35 border border-amber-400/40 space-y-2.5'>
                      <div className='flex items-center justify-between'>
                        <span className='font-extrabold text-amber-200 flex items-center gap-1.5'>
                          <AlertTriangle className='w-3.5 h-3.5 text-amber-400' />
                          <span>
                            إرسال تنبيه تحذيري يظهر في بروفايل (
                            {p.full_name || 'العميل'})
                          </span>
                        </span>
                        <button
                          type='button'
                          onClick={() => setWarningOpenId(null)}
                          className='text-slate-400 hover:text-white cursor-pointer'
                        >
                          <X className='w-4 h-4' />
                        </button>
                      </div>

                      {/* قوالب تنبيه سريعة بضغطة واحدة */}
                      <div className='flex flex-wrap gap-1.5'>
                        {[
                          'تنبيه: تم رصد إلغاء متكرر للطلبات بعد قبول السائق، في حالة التكرار سيتم حظر الحساب نهائياً.',
                          'تنبيه: يرجى الالتزام بالبيانات الصحيحة ومكان الاستلام المحدد لتجنب إيقاف الحساب.',
                          'تحذير إداري: وردت شكوى بخصوص التعامل أثناء الرحلة، يرجى الالتزام بقواعد المنصة.',
                        ].map((preset, idx) => (
                          <button
                            key={idx}
                            type='button'
                            onClick={() =>
                              setWarningInputs((prev) => ({
                                ...prev,
                                [p.id]: preset,
                              }))
                            }
                            className='px-2.5 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-amber-500/30 text-[11px] text-amber-100 cursor-pointer transition'
                          >
                            {preset.slice(0, 38)}...
                          </button>
                        ))}
                      </div>

                      <div className='flex flex-col sm:flex-row gap-2'>
                        <input
                          type='text'
                          value={warningInputs[p.id] || ''}
                          onChange={(e) =>
                            setWarningInputs((prev) => ({
                              ...prev,
                              [p.id]: e.target.value,
                            }))
                          }
                          placeholder='اكتب نص التنبيه الذي سيظهر للعميل في بروفايله...'
                          className='flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-amber-500/40 text-white outline-none focus:border-amber-400'
                        />
                        <button
                          type='button'
                          disabled={busyId === p.id}
                          onClick={() => handleSendWarning(p)}
                          className='px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition'
                        >
                          <Send className='w-3.5 h-3.5' />
                          <span>إرسال التنبيه</span>
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* خانة سبب الحظر */}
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
                      placeholder='اكتب سبب الحظر (سيظهر للعميل عند الحظر مع رقم واتساب الإدارة)...'
                      className='flex-1 min-w-[220px] px-3 py-2 rounded-xl bg-slate-950/90 border border-slate-800 focus:border-rose-500/50 text-white outline-none transition'
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
