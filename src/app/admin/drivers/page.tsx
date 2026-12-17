'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Search,
  ExternalLink,
  RefreshCw,
  FileDown,
  Eye,
  Send,
  MessageCircle,
  Phone,
  EyeOff,
  Copy,
  Check,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { generateDriverArchivePdf } from '@/lib/driver-docs';

interface AdminDriverRow {
  id: string;
  user_id: string;
  village_id: string;
  national_id_last4: string;
  national_id_full?: string | null;
  vehicle_type: string;
  vehicle_plate: string | null;
  approval_status:
    | 'pending'
    | 'approved'
    | 'rejected'
    | 'suspended'
    | 'blocked'
    | 'cancelled';
  subscription_active: boolean;
  telegram_linked: boolean;
  telegram_display_name: string | null;
  id_card_cloudinary_url: string | null;
  completed_trips: number;
  created_at: string;
  profiles: {
    full_name: string;
    phone: string | null;
    email: string;
    is_banned?: boolean | null;
    ban_reason?: string | null;
  } | null;
  villages: {
    name: string;
    telegram_chat_id: string | null;
  } | null;
}

export default function AdminDriversPage() {
  const [drivers, setDrivers] = useState<AdminDriverRow[]>([]);
  const [hiddenDriverIds, setHiddenDriverIds] = useState<string[]>([]);
  const [tab, setTab] = useState<
    'pending' | 'approved' | 'rejected' | 'blocked'
  >('pending');
  const [groupSearch, setGroupSearch] = useState('');
  const [selectedDriver, setSelectedDriver] = useState<AdminDriverRow | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================

  async function handleToggleBanDriverUser(
    driverUserId: string,
    currentlyBanned: boolean,
  ) {
    const supabase = createClient();
    const nextBanned = !currentlyBanned;

    const { error } = await supabase
      .from('profiles')
      .update({
        is_banned: nextBanned,
        ban_reason: nextBanned ? 'إيقاف وحظر حساب السائق من الإدارة' : null,
      })
      .eq('id', driverUserId);

    if (!error) {
      await supabase
        .from('drivers')
        .update({
          approval_status: nextBanned ? 'blocked' : 'approved',
        })
        .eq('user_id', driverUserId);

      await loadDrivers();
    }
  }
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================

  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  async function handleHideOrDeleteCancelledDriver(driverId: string) {
    setHiddenDriverIds((prev) =>
      prev.includes(driverId) ? prev : [...prev, driverId],
    );

    const supabase = createClient();

    await supabase
      .from('driver_cancelled_applications')
      .delete()
      .eq('id', driverId);

    await supabase
      .from('driver_national_ids')
      .delete()
      .eq('driver_id', driverId);

    const { error } = await supabase
      .from('drivers')
      .delete()
      .eq('id', driverId)
      .eq('approval_status', 'cancelled');

    if (error) {
      console.error('Error deleting cancelled driver application:', error);
    }

    setDrivers((prev) => prev.filter((item) => item.id !== driverId));
    if (selectedDriver?.id === driverId) {
      setSelectedDriver(null);
    }
  }

  async function loadDrivers() {
    setLoading(true);
    const supabase = createClient();

    const [
      { data: driversData, error: driversError },
      { data: nationalIdsData, error: idsError },
      { data: cancelledAppsData, error: cancelledError },
      { data: villagesData },
    ] = await Promise.all([
      supabase
        .from('drivers')
        .select(
          `
          id, user_id, village_id, national_id_last4, vehicle_type, vehicle_plate,
          approval_status, subscription_active, telegram_linked, telegram_display_name,
          id_card_cloudinary_url, completed_trips, created_at,
          profiles:user_id ( full_name, phone, email, is_banned, ban_reason ),
          villages:village_id ( name, telegram_chat_id )
        `,
        )
        .order('created_at', { ascending: false }),
      supabase
        .from('driver_national_ids')
        .select('driver_id, national_id_full'),
      supabase
        .from('driver_cancelled_applications')
        .select(
          `
          id, original_driver_id, user_id, village_id, national_id_last4,
          national_id_full, vehicle_type, vehicle_plate, id_card_cloudinary_url,
          telegram_linked, telegram_display_name, cancelled_at, created_at
        `,
        )
        .order('cancelled_at', { ascending: false }),
      supabase.from('villages').select('id, name, telegram_chat_id'),
    ]);

    if (driversError) {
      console.error('Error loading drivers:', driversError);
    }

    if (idsError) {
      console.warn('Could not load national IDs:', idsError.message);
    }

    if (cancelledError) {
      console.error(
        'Could not load cancelled applications:',
        cancelledError.message,
      );
    }

    const fullIdByDriverId = new Map<string, string>();
    for (const row of nationalIdsData ?? []) {
      if (row.driver_id && row.national_id_full) {
        fullIdByDriverId.set(row.driver_id, row.national_id_full);
      }
    }

    const villageMap = new Map<
      string,
      { name: string; telegram_chat_id: string | null }
    >();
    for (const v of villagesData ?? []) {
      villageMap.set(v.id, {
        name: v.name,
        telegram_chat_id: v.telegram_chat_id ?? null,
      });
    }

    const profileByUserId = new Map<string, AdminDriverRow['profiles']>();
    for (const d of (driversData as unknown as AdminDriverRow[]) ?? []) {
      if (d.user_id && d.profiles && !profileByUserId.has(d.user_id)) {
        profileByUserId.set(d.user_id, d.profiles);
      }
    }

    const mergedDrivers: AdminDriverRow[] = (
      (driversData as unknown as AdminDriverRow[]) ?? []
    ).map((driver) => ({
      ...driver,
      national_id_full: fullIdByDriverId.get(driver.id) ?? null,
    }));

    const cancelledRows: AdminDriverRow[] = (
      (cancelledAppsData as unknown as Array<{
        id: string;
        original_driver_id: string;
        user_id: string;
        village_id: string | null;
        national_id_last4: string;
        national_id_full?: string | null;
        vehicle_type: string;
        vehicle_plate: string | null;
        id_card_cloudinary_url: string | null;
        telegram_linked: boolean;
        telegram_display_name: string | null;
        cancelled_at: string;
        created_at: string;
      }>) ?? []
    ).map((c) => ({
      id: c.id,
      user_id: c.user_id,
      village_id: c.village_id || '',
      national_id_last4: c.national_id_last4,
      national_id_full: c.national_id_full ?? null,
      vehicle_type: c.vehicle_type,
      vehicle_plate: c.vehicle_plate,
      approval_status: 'cancelled',
      subscription_active: false,
      telegram_linked: c.telegram_linked,
      telegram_display_name: c.telegram_display_name,
      id_card_cloudinary_url: c.id_card_cloudinary_url,
      completed_trips: 0,
      created_at: c.cancelled_at || c.created_at,
      profiles: profileByUserId.get(c.user_id) ?? null,
      villages: c.village_id ? (villageMap.get(c.village_id) ?? null) : null,
    }));

    setDrivers([...mergedDrivers, ...cancelledRows]);
    setLoading(false);
  }

  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  // ==============================
  useEffect(() => {
    loadDrivers();
  }, []);
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================

  async function updateDriverStatus(
    driver: AdminDriverRow,
    nextStatus: 'approved' | 'rejected' | 'suspended' | 'blocked',
  ) {
    setActionLoading(true);
    const supabase = createClient();

    await supabase
      .from('drivers')
      .update({
        approval_status: nextStatus,
        is_available: nextStatus === 'approved',
        updated_at: new Date().toISOString(),
      })
      .eq('id', driver.id);

    if (nextStatus === 'approved' && driver.user_id) {
      await supabase
        .from('profiles')
        .update({
          is_banned: false,
          ban_reason: null,
        })
        .eq('id', driver.user_id);
    }

    await supabase.from('audit_logs').insert({
      action_type: `DRIVER_${nextStatus.toUpperCase()}`,
      target_table: 'drivers',
      target_id: driver.id,
      metadata_json: JSON.stringify({
        driver_name: driver.profiles?.full_name,
        village: driver.villages?.name,
      }),
    });

    setActionLoading(false);
    setSelectedDriver(null);
    loadDrivers();
  }
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  const normalizeText = (val: unknown) =>
    String(val ?? '')
      .toLowerCase()
      .trim();

  const normalizePhoneDigits = (val: unknown) => {
    const digits = String(val ?? '').replace(/\D+/g, '');
    if (digits.startsWith('20') && digits.length > 10) {
      return digits.slice(2);
    }
    return digits;
  };

  const rawQuery = groupSearch.trim();
  const q = normalizeText(rawQuery);
  const qDigits = normalizePhoneDigits(rawQuery);

  const matchesDriverQuery = (d: any) => {
    if (!q) return true;

    const profile = Array.isArray(d.profiles) ? d.profiles[0] : d.profiles;

    const villageName = normalizeText(d.villages?.name);
    const driverName = normalizeText(
      profile?.full_name ||
        profile?.name ||
        d.full_name ||
        d.name ||
        d.telegram_display_name ||
        d.telegram_username,
    );
    const rawPhone = profile?.phone || d.phone || '';
    const phoneText = normalizeText(rawPhone);
    const phoneDigits = normalizePhoneDigits(rawPhone);

    const textMatch =
      villageName.includes(q) ||
      driverName.includes(q) ||
      phoneText.includes(q);

    const digitMatch =
      qDigits.length >= 3 &&
      phoneDigits.length > 0 &&
      (phoneDigits.includes(qDigits) ||
        `0${phoneDigits}`.includes(qDigits) ||
        qDigits.includes(phoneDigits));

    return textMatch || digitMatch;
  };

  const filteredDrivers = drivers.filter((d) => {
    if (hiddenDriverIds.includes(d.id)) return false;

    const tabMatch =
      tab === 'pending'
        ? d.approval_status === 'pending' || d.approval_status === 'cancelled'
        : tab === 'rejected'
          ? d.approval_status === 'rejected'
          : tab === 'blocked'
            ? d.approval_status === 'blocked' ||
              d.approval_status === 'suspended'
            : d.approval_status === 'approved';

    return tabMatch && matchesDriverQuery(d);
  });

  const villageGroupsMap = new Map<
    string,
    {
      id: string;
      name: string;
      chatId: string;
    }
  >();

  for (const d of drivers) {
    const villageName = d.villages?.name;
    const villageId = d.village_id;
    if (!villageName || !villageId) continue;

    if (!matchesDriverQuery(d)) continue;

    if (!villageGroupsMap.has(villageId)) {
      villageGroupsMap.set(villageId, {
        id: villageId,
        name: villageName,
        chatId: d.villages?.telegram_chat_id?.trim() || '',
      });
    }
  }

  const villageGroups = Array.from(villageGroupsMap.values());

  // ===============================
  // ===============================
  // ===============================
  // ===============================

  const getWhatsappUrl = (phone: string) => {
    const digits = phone.replace(/\D+/g, '');
    if (!digits) return null;

    // لو الرقم مصري وبيبدأ بـ 01 (مثلاً 010...) نحوله لـ 2010...
    const formatted = digits.startsWith('0')
      ? `2${digits}`
      : digits.startsWith('20')
        ? digits
        : `20${digits}`;

    return `https://wa.me/${formatted}`;
  };

  // ===============================
  // ===============================
  // ==============================
  const [groupsModalOpen, setGroupsModalOpen] = useState(false);
  const [copiedGroupId, setCopiedGroupId] = useState<string | null>(null);
  const [groupPage, setGroupPage] = useState(1);
  const GROUPS_PER_PAGE = 6;

  const visibleVillageGroups = useMemo(
    () => villageGroups.slice(0, 2),
    [villageGroups],
  );

  const filteredModalGroups = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    if (!q) return villageGroups;
    return villageGroups.filter((g) => g.name.toLowerCase().includes(q));
  }, [villageGroups, groupSearch]);

  const totalGroupPages = Math.max(
    1,
    Math.ceil(filteredModalGroups.length / GROUPS_PER_PAGE),
  );
  const safeGroupPage = Math.min(groupPage, totalGroupPages);

  const paginatedModalGroups = useMemo(() => {
    const start = (safeGroupPage - 1) * GROUPS_PER_PAGE;
    return filteredModalGroups.slice(start, start + GROUPS_PER_PAGE);
  }, [filteredModalGroups, safeGroupPage]);

  function getTelegramGroupHref(chatId?: string | null): string {
    if (!chatId) return 'https://t.me';
    return chatId.startsWith('http')
      ? chatId
      : `https://web.telegram.org/k/#${chatId}`;
  }

  async function handleCopyGroupLink(groupId: string, href: string) {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(href);
      } else if (typeof document !== 'undefined') {
        const textarea = document.createElement('textarea');
        textarea.value = href;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }

      setCopiedGroupId(groupId);
      window.setTimeout(() => {
        setCopiedGroupId((prev) => (prev === groupId ? null : prev));
      }, 1800);
    } catch (err) {
      console.error('Failed to copy group link:', err);
    }
  }
  // ==============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  // ===============================
  return (
    <div className='space-y-6'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl font-extrabold text-white'>Drivers</h1>
          <p className='text-xs sm:text-sm text-slate-300'>
            مراجعة البيانات ومقارنة البطاقة قبل الاعتماد، ومتابعة جروبات
            تيليجرام القرى
          </p>
        </div>

        <button
          type='button'
          onClick={loadDrivers}
          className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer'
        >
          <RefreshCw className='w-3.5 h-3.5' />
          <span>Refresh</span>
        </button>
      </div>

      {/* تبويبات سريعة ومنظمة */}
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div className='flex items-center gap-2 p-1 rounded-xl bg-slate-900/60 border border-slate-400/15 flex-wrap'>
          {(['pending', 'approved', 'rejected', 'blocked'] as const).map(
            (t) => (
              <button
                key={t}
                type='button'
                onClick={() => setTab(t)}
                dir='ltr'
                className={`px-4 py-2 rounded-lg text-xs font-extrabold uppercase transition-colors cursor-pointer ${
                  tab === t
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {t}
              </button>
            ),
          )}
        </div>
        {/* === */}
        {/* === */}
        {/* بحث سريع في القرى والسائقين */}
        <div className='relative w-full sm:w-80'>
          <Search className='w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2' />
          <input
            type='text'
            value={groupSearch}
            onChange={(e) => setGroupSearch(e.target.value)}
            placeholder='ابحث بالقرية، اسم السواق، أو رقم التليفون...'
            className='w-full pr-10 pl-8 py-2.5 rounded-2xl bg-slate-900/75 border border-slate-400/20 focus:border-purple-400/60 focus:ring-2 focus:ring-purple-500/20 outline-none text-xs text-white placeholder:text-slate-400 transition-all'
          />
          {groupSearch && (
            <button
              type='button'
              onClick={() => setGroupSearch('')}
              aria-label='مسح البحث'
              className='absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs px-1.5 py-0.5 rounded-lg hover:bg-slate-800/80 transition-colors cursor-pointer'
            >
              ✕
            </button>
          )}
        </div>

        {/* === */}
        {/* === */}
        {/* === */}
        {/* === */}
        {/* === */}
        {/* === */}
      </div>
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* شريط الوصول السريع لجروبات تيليجرام */}
      {villageGroups.length > 0 ? (
        <div className='space-y-2'>
          <div className='flex flex-wrap items-center gap-2'>
            <span className='text-xs text-slate-300 font-bold flex items-center gap-1'>
              <Send className='w-3.5 h-3.5 text-blue-400' />
              <span>جروبات القرى:</span>
            </span>

            {visibleVillageGroups.map((g) => {
              const groupHref = getTelegramGroupHref(g.chatId);
              const isCopied = copiedGroupId === g.id;

              return (
                <div
                  key={g.id}
                  className='inline-flex items-center rounded-lg bg-blue-500/15 border border-blue-400/30 overflow-hidden'
                >
                  <a
                    href={groupHref}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='px-3 py-1.5 hover:bg-blue-500/25 text-blue-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors'
                  >
                    <span>{g.name}</span>
                    <ExternalLink className='w-3 h-3' />
                  </a>

                  <button
                    type='button'
                    onClick={() => handleCopyGroupLink(g.id, groupHref)}
                    title={`نسخ رابط جروب ${g.name}`}
                    aria-label={`نسخ رابط جروب ${g.name}`}
                    className='px-2 py-1.5 border-r border-blue-400/25 hover:bg-blue-500/25 text-blue-200 hover:text-white transition-colors cursor-pointer'
                  >
                    {isCopied ? (
                      <Check className='w-3.5 h-3.5 text-emerald-300' />
                    ) : (
                      <Copy className='w-3.5 h-3.5' />
                    )}
                  </button>
                </div>
              );
            })}

            {villageGroups.length > 2 ? (
              <button
                type='button'
                onClick={() => {
                  setGroupSearch('');
                  setGroupPage(1);
                  setGroupsModalOpen(true);
                }}
                className='px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer'
              >
                <span>+{villageGroups.length - 2} الباقي</span>
              </button>
            ) : null}
          </div>

          {/* مودال عرض القرى مع البحث والـ Pagination */}
          {groupsModalOpen ? (
            <div
              className='fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4'
              onClick={() => setGroupsModalOpen(false)}
            >
              <div
                className='w-full max-w-md rounded-2xl bg-slate-900 border border-slate-400/20 p-5 space-y-4 shadow-2xl'
                onClick={(e) => e.stopPropagation()}
              >
                <div className='flex items-center justify-between border-b border-slate-400/15 pb-3'>
                  <div className='flex items-center gap-2'>
                    <Send className='w-4 h-4 text-blue-400' />
                    <h3 className='text-sm font-extrabold text-white'>
                      جميع جروبات القرى ({filteredModalGroups.length})
                    </h3>
                  </div>
                  <button
                    type='button'
                    onClick={() => setGroupsModalOpen(false)}
                    className='p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer'
                    aria-label='إغلاق'
                  >
                    <X className='w-4 h-4' />
                  </button>
                </div>

                {/* حقل البحث السريع */}
                <div className='relative'>
                  <Search className='w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2' />
                  <input
                    type='text'
                    value={groupSearch}
                    onChange={(e) => {
                      setGroupSearch(e.target.value);
                      setGroupPage(1);
                    }}
                    placeholder='ابحث باسم القرية...'
                    className='w-full pr-8 pl-3 py-2 rounded-xl bg-slate-950/70 border border-slate-400/20 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-400/50'
                  />
                </div>

                {/* قائمة القرى للصفحة الحالية */}
                <div className='space-y-2 min-h-[220px]'>
                  {paginatedModalGroups.length > 0 ? (
                    paginatedModalGroups.map((g) => {
                      const groupHref = getTelegramGroupHref(g.chatId);
                      const isCopied = copiedGroupId === g.id;

                      return (
                        <div
                          key={g.id}
                          className='flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-950/55 border border-slate-400/15'
                        >
                          <span className='text-xs sm:text-sm font-bold text-white truncate'>
                            {g.name}
                          </span>

                          <div className='flex items-center gap-1.5 shrink-0'>
                            <button
                              type='button'
                              onClick={() =>
                                handleCopyGroupLink(g.id, groupHref)
                              }
                              className='px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-slate-100 inline-flex items-center gap-1 transition-colors cursor-pointer'
                            >
                              {isCopied ? (
                                <>
                                  <Check className='w-3.5 h-3.5 text-emerald-300' />
                                  <span className='text-emerald-300'>
                                    تم النسخ
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Copy className='w-3.5 h-3.5' />
                                  <span>نسخ</span>
                                </>
                              )}
                            </button>

                            <a
                              href={groupHref}
                              target='_blank'
                              rel='noopener noreferrer'
                              className='px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1 transition-colors'
                            >
                              <span>فتح</span>
                              <ExternalLink className='w-3 h-3' />
                            </a>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className='text-xs text-slate-400 text-center py-10'>
                      لا توجد قرية مطابقة لبحثك.
                    </p>
                  )}
                </div>

                {/* شريط Pagination */}
                {filteredModalGroups.length > GROUPS_PER_PAGE ? (
                  <div className='flex items-center justify-between pt-3 border-t border-slate-400/15 text-xs'>
                    <button
                      type='button'
                      disabled={safeGroupPage <= 1}
                      onClick={() => setGroupPage((p) => Math.max(1, p - 1))}
                      className='px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40 disabled:pointer-events-none text-white font-bold cursor-pointer'
                    >
                      السابق
                    </button>

                    <span className='text-slate-300 font-bold tabular-nums'>
                      صفحة {safeGroupPage} من {totalGroupPages}
                    </span>

                    <button
                      type='button'
                      disabled={safeGroupPage >= totalGroupPages}
                      onClick={() =>
                        setGroupPage((p) => Math.min(totalGroupPages, p + 1))
                      }
                      className='px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40 disabled:pointer-events-none text-white font-bold cursor-pointer'
                    >
                      التالي
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* قائمة السائقين */}
      {loading ? (
        <div className='rounded-2xl glass-panel p-8 text-center text-slate-300 text-sm'>
          جاري تحميل بيانات السائقين...
        </div>
      ) : filteredDrivers.length === 0 ? (
        <div className='rounded-2xl glass-panel p-8 text-center text-slate-300 text-sm'>
          لا يوجد سائقون مطابقون للبحث أو القسم الحالي.
        </div>
      ) : (
        <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
          {filteredDrivers.map((d) => {
            const profile = Array.isArray(d.profiles)
              ? d.profiles[0]
              : d.profiles;
            const isBanned = Boolean(profile?.is_banned);
            const isCancelledByDriver = d.approval_status === 'cancelled';
            const driverDisplayName =
              profile?.full_name ||
              profile?.name ||
              d.telegram_display_name ||
              'Driver';
            const driverPhone = profile?.phone || d.phone || 'غير مسجل';

            return (
              <div
                key={`${d.approval_status}-${d.id}`}
                className={`group rounded-2xl glass-panel p-5 space-y-3.5 border transition-all ${
                  isCancelledByDriver
                    ? 'border-amber-400/40 bg-amber-950/15 hover:border-amber-400/60'
                    : 'border-slate-400/20 hover:border-purple-400/35'
                }`}
              >
                <div className='flex items-start justify-between gap-3'>
                  <div className='space-y-1.5 min-w-0'>
                    <div className='flex flex-wrap items-center gap-2'>
                      <h3 className='text-base font-extrabold text-white truncate'>
                        {driverDisplayName}
                      </h3>

                      {isBanned && (
                        <span className='px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/20 text-rose-200 border border-rose-500/35'>
                          محظور
                        </span>
                      )}

                      {isCancelledByDriver && (
                        <>
                          <span className='px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-500/20 text-amber-200 border border-amber-400/40'>
                            تم الإلغاء بواسطة السائق
                          </span>
                          <span className='px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-500/25 text-slate-200 border border-slate-400/30'>
                            ملغي • جاهز للإخفاء
                          </span>
                        </>
                      )}
                    </div>

                    <div className='flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300'>
                      <span>
                        القرية:{' '}
                        <strong className='text-white font-semibold'>
                          {d.villages?.name || 'غير محدد'}
                        </strong>
                      </span>
                      <span className='text-slate-500'>•</span>
                      {/* ========= */}
                      {/* ========= */}
                      {/* ========= */}
                      {/* ========= */}
                      <span className='inline-flex flex-wrap items-center gap-2'>
                        <span>الهاتف:</span>

                        {driverPhone !== 'غير مسجل' ? (
                          <>
                            <span
                              dir='ltr'
                              className='font-mono text-purple-200'
                            >
                              {driverPhone}
                            </span>

                            {/* زر الاتصال المباشر */}
                            <a
                              href={`tel:${driverPhone}`}
                              title='اتصال مباشر'
                              aria-label='اتصال مباشر'
                              className='inline-flex items-center justify-center w-6 h-6 rounded-lg bg-blue-500/20 hover:bg-blue-500/35 border border-blue-400/30 text-blue-300 transition-colors'
                            >
                              <Phone className='w-3.5 h-3.5' />
                            </a>

                            {/* زر الواتساب */}
                            <a
                              href={getWhatsappUrl(driverPhone) || undefined}
                              target='_blank'
                              rel='noopener noreferrer'
                              title='مراسلة عبر واتساب'
                              aria-label='مراسلة عبر واتساب'
                              className='inline-flex items-center justify-center w-6 h-6 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/30 text-emerald-300 transition-colors'
                            >
                              <MessageCircle className='w-3.5 h-3.5' />
                            </a>
                          </>
                        ) : (
                          <span className='text-slate-400'>غير مسجل</span>
                        )}
                      </span>

                      {/* ========= */}
                      {/* ========= */}
                      {/* ========= */}
                      {/* ========= */}
                    </div>

                    <p className='text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5'>
                      <span>وقت التقديم:</span>
                      <span
                        dir='ltr'
                        className='font-mono tabular-nums text-slate-300 bg-slate-900/60 border border-slate-400/15 px-2 py-0.5 rounded-md'
                      >
                        {new Date(d.created_at).toLocaleString('en-GB', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: true,
                        })}
                      </span>
                    </p>
                  </div>

                  <span
                    dir='ltr'
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                      d.telegram_linked
                        ? 'bg-blue-500/15 text-blue-200 border-blue-400/30'
                        : 'bg-slate-500/15 text-slate-300 border-slate-400/20'
                    }`}
                  >
                    {d.telegram_linked
                      ? `TG: ${d.telegram_display_name || 'Linked'}`
                      : 'TG Pending'}
                  </span>
                </div>

                <div className='flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-400/15'>
                  <span className='text-xs text-slate-300 font-medium'>
                    بطاقة:{' '}
                    <span className='font-mono'>****{d.national_id_last4}</span>{' '}
                    • <span className='text-slate-200'>{d.vehicle_type}</span>
                  </span>

                  <div className='flex flex-wrap items-center gap-2'>
                    {isCancelledByDriver && (
                      <button
                        type='button'
                        onClick={() => handleHideOrDeleteCancelledDriver(d.id)}
                        className='px-3 py-1.5 rounded-xl bg-slate-700/40 hover:bg-red-600/35 border border-slate-400/25 hover:border-red-400/40 text-slate-100 hover:text-red-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors'
                      >
                        <EyeOff className='w-3.5 h-3.5' />
                        <span>إخفاء وحذف الطلب</span>
                      </button>
                    )}

                    <button
                      type='button'
                      onClick={() =>
                        handleToggleBanDriverUser(d.user_id, isBanned)
                      }
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                        isBanned || d.approval_status === 'blocked'
                          ? 'bg-emerald-600/25 hover:bg-emerald-600/40 border-emerald-500/40 text-emerald-200'
                          : 'bg-rose-600/25 hover:bg-rose-600/40 border-rose-500/40 text-rose-200'
                      }`}
                    >
                      {isBanned || d.approval_status === 'blocked'
                        ? 'فك حظر الحساب'
                        : 'حظر الحساب'}
                    </button>

                    <button
                      type='button'
                      onClick={() => setSelectedDriver(d)}
                      className='px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm shadow-purple-950/50'
                    >
                      <Eye className='w-3.5 h-3.5' />
                      <span>Review</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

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
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* نافذة المراجعة الدقيقة للسائق (Modal) */}
      {selectedDriver ? (
        <div className='fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4'>
          <div className='w-full max-w-2xl rounded-3xl glass-panel p-6 space-y-5 max-h-[90vh] overflow-y-auto'>
            <div className='flex items-center justify-between border-b border-slate-400/15 pb-3'>
              <h2 className='text-lg font-extrabold text-white'>
                مراجعة ملف السائق: {selectedDriver.profiles?.full_name}
              </h2>
              <button
                type='button'
                onClick={() => setSelectedDriver(null)}
                className='text-xs text-slate-300 hover:text-white px-2.5 py-1 rounded-lg bg-white/10 cursor-pointer'
              >
                Close
              </button>
            </div>

            <div className='grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-200 bg-slate-900/50 p-4 rounded-2xl'>
              <div>
                القرية: <strong>{selectedDriver.villages?.name}</strong>
              </div>
              {(() => {
                const rawPhone = selectedDriver.profiles?.phone?.trim() || '';
                const digitsOnly = rawPhone.replace(/\D/g, '');
                const whatsappPhone = digitsOnly.startsWith('01')
                  ? `20${digitsOnly.slice(1)}`
                  : digitsOnly;

                return (
                  <div className='flex items-center justify-between gap-2 flex-wrap'>
                    <div>
                      الهاتف:{' '}
                      <strong dir='ltr'>{rawPhone || 'غير متوفر'}</strong>
                    </div>

                    {digitsOnly && (
                      <div className='flex items-center gap-2'>
                        <a
                          href={`tel:${rawPhone}`}
                          title='اتصال مباشر'
                          aria-label='اتصال مباشر'
                          className='p-2 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-400 transition-colors'
                        >
                          <Phone className='w-4 h-4' />
                        </a>

                        <a
                          href={`https://wa.me/${whatsappPhone}`}
                          target='_blank'
                          rel='noopener noreferrer'
                          title='مراسلة واتساب'
                          aria-label='مراسلة واتساب'
                          className='p-2 rounded-lg bg-green-600/15 hover:bg-green-600/25 text-green-400 transition-colors'
                        >
                          <MessageCircle className='w-4 h-4' />
                        </a>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div>
                الرقم القومي للبطاقة:{' '}
                <strong dir='ltr'>
                  {selectedDriver.national_id_full ??
                    `****${selectedDriver.national_id_last4}`}
                </strong>
              </div>

              <div>
                نوع المركبة: <strong>{selectedDriver.vehicle_type}</strong>
              </div>
              <div>
                حساب تيليجرام:{' '}
                <strong>
                  {selectedDriver.telegram_display_name || 'لم يربط البوت بعد'}
                </strong>
              </div>
              <div>
                التوقيت الدقيق:{' '}
                <strong>
                  {new Date(selectedDriver.created_at).toLocaleString('ar-EG', {
                    dateStyle: 'short',
                    timeStyle: 'medium',
                  })}
                </strong>
              </div>
            </div>

            {selectedDriver.id_card_cloudinary_url ? (
              <div className='space-y-2'>
                <p className='text-xs font-bold text-blue-300'>
                  صورة البطاقة المرفقة للمطابقة:
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedDriver.id_card_cloudinary_url}
                  alt='Driver ID Card'
                  className='max-h-72 rounded-2xl mx-auto border border-slate-400/20 object-contain'
                />
              </div>
            ) : (
              <p className='text-xs text-amber-300'>
                لم يتم رفع صورة سحابية؛ راجع ملف الـ PDF المحلي المحفوظ أثناء
                التقديم.
              </p>
            )}

            <div className='flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-400/15'>
              <button
                type='button'
                onClick={() =>
                  generateDriverArchivePdf({
                    driverId: selectedDriver.id,
                    fullName: selectedDriver.profiles?.full_name || 'Driver',
                    phone: selectedDriver.profiles?.phone || '',
                    nationalIdLast4: selectedDriver.national_id_last4,
                    nationalIdFull: selectedDriver.national_id_full || '',
                    villageName: selectedDriver.villages?.name || '',
                    vehicleType: selectedDriver.vehicle_type,
                    profileUrl: `${window.location.origin}/driver`,
                    idCardDataUrl: selectedDriver.id_card_cloudinary_url,
                  })
                }
                className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer'
              >
                <FileDown className='w-4 h-4 text-purple-300' />
                <span>Download PDF</span>
              </button>

              <div className='flex flex-wrap items-center gap-2'>
                <button
                  type='button'
                  disabled={actionLoading}
                  onClick={() => updateDriverStatus(selectedDriver, 'approved')}
                  className='px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer'
                >
                  <CheckCircle2 className='w-4 h-4' />
                  <span>Approve</span>
                </button>

                <button
                  type='button'
                  disabled={actionLoading}
                  onClick={() => updateDriverStatus(selectedDriver, 'rejected')}
                  className='px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer'
                >
                  <XCircle className='w-4 h-4' />
                  <span>Reject</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
    </div>
  );
}
