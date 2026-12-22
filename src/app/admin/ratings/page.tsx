'use client';
import { NiceSelect, type NiceSelectOption } from '@/components/NiceSelect';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Calendar,
  Car,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  EyeOff,
  FilterX,
  Mail,
  MapPin,
  MessageSquareReply,
  Phone,
  Route,
  Search,
  Sparkles,
  Star,
  Trash2,
  User,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

type TimeFilterKey = 'all' | 'today' | 'week' | 'month';
type RatingCategoryFilter =
  | 'all'
  | 'five'
  | 'four'
  | 'low'
  | 'hidden'
  | 'unreplied';
type SortOrderKey = 'newest' | 'oldest' | 'highest' | 'lowest';

// ===


// ===
// ===
interface RatingAdminRow {
  id: string;
  ride_id: string | null;
  customer_id: string | null;
  driver_id: string | null;
  stars: number;
  comment: string | null;
  is_hidden?: boolean | null;
  admin_reply?: string | null;
  created_at: string;
}

interface ProfileMini {
  id: string;
  full_name: string | null;
  phone: string | null;
  email: string | null;
}

interface DriverMini {
  id: string;
  user_id: string | null;
  vehicle_type: string | null;
  vehicle_plate: string | null;
}

interface RideMini {
  id: string;
  tracking_code: string | null;
  ride_type: string | null;
  pickup_address: string | null;
  dropoff_address: string | null;
  final_price_egp: number | null;
  offered_price_egp: number | null;
}

interface EnrichedRatingRow extends RatingAdminRow {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  driverName: string;
  driverPhone: string;
  vehicleInfo: string;
  trackingCode: string;
  rideTypeLabel: string;
  routeText: string;
  priceEgp: number | null;
}

const PAGE_SIZE = 8;

function getRideTypeArabic(type: string | null): string {
  const key = (type || '').toLowerCase();
  if (key === 'passenger' || key === 'ride') return 'مشوار ركاب';
  if (key === 'parcel' || key === 'delivery') return 'توصيل طرد';
  if (key === 'home_order') return 'طلب منزلي';
  return type ? 'مشوار' : 'غير محدد';
}

function passesTimeFilter(iso: string, filter: TimeFilterKey): boolean {
  if (filter === 'all') return true;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return false;

  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();

  if (filter === 'today') return ts >= startOfToday;
  if (filter === 'week') return ts >= Date.now() - 7 * 24 * 60 * 60 * 1000;
  if (filter === 'month') return ts >= Date.now() - 30 * 24 * 60 * 60 * 1000;
  return true;
}

const PAGE_SIZE_OPTIONS = [
  { value: 5, label: '5 / صفحة' },
  { value: 10, label: '10 / صفحة' },
  { value: 20, label: '20 / صفحة' },
  { value: 50, label: '50 / صفحة' },
];

export default function AdminRatingsPage() {
  const [rows, setRows] = useState<EnrichedRatingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [repliesDraft, setRepliesDraft] = useState<Record<string, string>>({});
  const [savingReplyId, setSavingReplyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // الفلاتر والترتيب والصفحات
  const [categoryFilter, setCategoryFilter] =
    useState<RatingCategoryFilter>('all');
  const [timeFilter, setTimeFilter] = useState<TimeFilterKey>('all');
  const [sortOrder, setSortOrder] = useState<SortOrderKey>('newest');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [pageSize, setPageSize] = useState<number>(5);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [showScrollTop, setShowScrollTop] = useState<boolean>(false);

  const scrollBoxRef = useRef<HTMLDivElement | null>(null);

  const resetScrollTop = () => {
    const el = scrollBoxRef.current;
    if (el) {
      el.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
    }
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setCurrentPage(1);
    resetScrollTop();
  };

  const handleCategoryFilterChange = (nextCategory: RatingCategoryFilter) => {
    setCategoryFilter(nextCategory);
    setCurrentPage(1);
  };

  const handleTimeFilterChange = (nextTime: TimeFilterKey) => {
    setTimeFilter(nextTime);
    setCurrentPage(1);
  };

  const handleSortOrderChange = (nextSort: SortOrderKey) => {
    setSortOrder(nextSort);
    setCurrentPage(1);
  };

  const handleSearchQueryChange = (nextQuery: string) => {
    setSearchQuery(nextQuery);
    setCurrentPage(1);
  };

  // =============
  // =============
  // =============
  // =============
  // =============

  // =============
  // =============
  // =============
  // =============
  // =============
  // =============
  useEffect(() => {
    if (!statusMsg) return;
    const t = window.setTimeout(() => setStatusMsg(null), 3000);
    return () => window.clearTimeout(t);
  }, [statusMsg]);

  const loadRatings = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('ratings')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(300);

      if (error) {
        setStatusMsg(`تعذر تحميل التقييمات: ${error.message}`);
        setRows([]);
        return;
      }

      const rawRatings = (data as RatingAdminRow[]) || [];

      const customerIds = Array.from(
        new Set(
          rawRatings
            .map((r) => r.customer_id)
            .filter((id): id is string => Boolean(id)),
        ),
      );
      const driverIds = Array.from(
        new Set(
          rawRatings
            .map((r) => r.driver_id)
            .filter((id): id is string => Boolean(id)),
        ),
      );
      const rideIds = Array.from(
        new Set(
          rawRatings
            .map((r) => r.ride_id)
            .filter((id): id is string => Boolean(id)),
        ),
      );

      const [driversRes, ridesRes] = await Promise.all([
        driverIds.length > 0
          ? supabase
              .from('drivers')
              .select('id, user_id, vehicle_type, vehicle_plate')
              .in('id', driverIds)
          : Promise.resolve({ data: [] as DriverMini[] }),
        rideIds.length > 0
          ? supabase
              .from('rides')
              .select(
                'id, tracking_code, ride_type, pickup_address, dropoff_address, final_price_egp, offered_price_egp',
              )
              .in('id', rideIds)
          : Promise.resolve({ data: [] as RideMini[] }),
      ]);

      const driversList = (driversRes.data as DriverMini[]) || [];
      const driverMap = new Map<string, DriverMini>();
      driversList.forEach((d) => driverMap.set(d.id, d));

      const allProfileIds = Array.from(
        new Set([
          ...customerIds,
          ...driversList
            .map((d) => d.user_id)
            .filter((uid): uid is string => Boolean(uid)),
        ]),
      );

      const profilesRes =
        allProfileIds.length > 0
          ? await supabase
              .from('profiles')
              .select('id, full_name, phone, email')
              .in('id', allProfileIds)
          : { data: [] as ProfileMini[] };

      const profileMap = new Map<string, ProfileMini>();
      ((profilesRes.data as ProfileMini[]) || []).forEach((p) =>
        profileMap.set(p.id, p),
      );

      const rideMap = new Map<string, RideMini>();
      ((ridesRes.data as RideMini[]) || []).forEach((rd) =>
        rideMap.set(rd.id, rd),
      );

      const enriched: EnrichedRatingRow[] = rawRatings.map((r) => {
        const cust = r.customer_id ? profileMap.get(r.customer_id) : undefined;
        const drv = r.driver_id ? driverMap.get(r.driver_id) : undefined;
        const drvProfile = drv?.user_id
          ? profileMap.get(drv.user_id)
          : undefined;
        const ride = r.ride_id ? rideMap.get(r.ride_id) : undefined;

        const vehicleParts = [drv?.vehicle_type, drv?.vehicle_plate].filter(
          Boolean,
        );
        const routeParts = [ride?.pickup_address, ride?.dropoff_address].filter(
          Boolean,
        );

        return {
          ...r,
          customerName: cust?.full_name?.trim() || 'عميل غير مسجل الاسم',
          customerPhone: cust?.phone?.trim() || '',
          customerEmail: cust?.email?.trim() || '',
          driverName: drvProfile?.full_name?.trim() || 'كابتن غير محدد',
          driverPhone: drvProfile?.phone?.trim() || '',
          vehicleInfo: vehicleParts.join(' • '),
          trackingCode: ride?.tracking_code?.trim() || '',
          rideTypeLabel: getRideTypeArabic(ride?.ride_type || null),
          routeText:
            routeParts.length > 0
              ? routeParts.join(' ← ')
              : 'تفاصيل المسار غير متوفرة',
          priceEgp: ride?.final_price_egp ?? ride?.offered_price_egp ?? null,
        };
      });

      setRows(enriched);
      const nextDrafts: Record<string, string> = {};
      for (const item of enriched) {
        nextDrafts[item.id] = item.admin_reply || '';
      }
      setRepliesDraft(nextDrafts);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRatings();
  }, [loadRatings]);

  const analytics = useMemo(() => {
    const total = rows.length;
    const avgStars =
      total > 0
        ? (
            rows.reduce((sum, item) => sum + (Number(item.stars) || 0), 0) /
            total
          ).toFixed(2)
        : '0.00';
    const fiveStars = rows.filter((r) => r.stars === 5).length;
    const fourStars = rows.filter((r) => r.stars === 4).length;
    const lowStars = rows.filter((r) => r.stars <= 3).length;
    const hiddenCount = rows.filter((r) => Boolean(r.is_hidden)).length;
    const unrepliedCount = rows.filter(
      (r) => !(r.admin_reply && r.admin_reply.trim().length > 0),
    ).length;

    return {
      total,
      avgStars,
      fiveStars,
      fourStars,
      lowStars,
      hiddenCount,
      unrepliedCount,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = rows.filter((r) => {
      if (categoryFilter === 'five' && r.stars !== 5) return false;
      if (categoryFilter === 'four' && r.stars !== 4) return false;
      if (categoryFilter === 'low' && r.stars > 3) return false;
      if (categoryFilter === 'hidden' && !r.is_hidden) return false;
      if (
        categoryFilter === 'unreplied' &&
        Boolean(r.admin_reply && r.admin_reply.trim())
      ) {
        return false;
      }

      if (!passesTimeFilter(r.created_at, timeFilter)) return false;

      if (q) {
        const hay = [
          r.customerName,
          r.customerPhone,
          r.customerEmail,
          r.driverName,
          r.driverPhone,
          r.vehicleInfo,
          r.trackingCode,
          r.routeText,
          r.comment || '',
          r.admin_reply || '',
          `${r.stars}`,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === 'highest') return b.stars - a.stars;
      if (sortOrder === 'lowest') return a.stars - b.stars;
      const tA = Date.parse(a.created_at) || 0;
      const tB = Date.parse(b.created_at) || 0;
      return sortOrder === 'newest' ? tB - tA : tA - tB;
    });
  }, [rows, categoryFilter, timeFilter, searchQuery, sortOrder]);
  // =====
  // =====
  // =====
  // =====
  // =====
  // =====
  // =====
  // =====
  // =====
  // =====
  // =====
  useEffect(() => {
    setCurrentPage(1);
    scrollBoxRef.current?.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  }, [categoryFilter, timeFilter, searchQuery, sortOrder, pageSize]);

  const totalItems = filteredRows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const paginatedRows = useMemo(
    () => filteredRows.slice(startIndex, endIndex),
    [filteredRows, startIndex, endIndex],
  );
  // ===========
  // ===========
  // ===========
  // ===========
  // ===========
  // ===========
  // ===========
  // ===========
  async function handleToggleHide(row: EnrichedRatingRow) {
    const supabase = createClient();
    const nextHidden = !Boolean(row.is_hidden);
    const { error } = await supabase
      .from('ratings')
      .update({ is_hidden: nextHidden })
      .eq('id', row.id);

    if (!error) {
      setRows((prev) =>
        prev.map((item) =>
          item.id === row.id ? { ...item, is_hidden: nextHidden } : item,
        ),
      );
      setStatusMsg(
        nextHidden ? 'تم إخفاء التقييم بنجاح.' : 'تم إظهار التقييم.',
      );
    } else {
      setStatusMsg(`تعذر تحديث حالة الإخفاء: ${error.message}`);
    }
  }

  async function handleSaveReply(rowId: string) {
    setSavingReplyId(rowId);
    try {
      const supabase = createClient();
      const replyText = (repliesDraft[rowId] || '').trim();
      const { error } = await supabase
        .from('ratings')
        .update({ admin_reply: replyText || null })
        .eq('id', rowId);

      if (!error) {
        setRows((prev) =>
          prev.map((item) =>
            item.id === rowId
              ? { ...item, admin_reply: replyText || null }
              : item,
          ),
        );
        setStatusMsg('تم حفظ رد الإدارة بنجاح.');
      } else {
        setStatusMsg(`تعذر حفظ الرد: ${error.message}`);
      }
    } finally {
      setSavingReplyId(null);
    }
  }

  async function handleDeleteRating(rowId: string) {
    const supabase = createClient();
    const { error } = await supabase.from('ratings').delete().eq('id', rowId);
    if (!error) {
      setRows((prev) => prev.filter((item) => item.id !== rowId));
      setStatusMsg('تم حذف التقييم نهائياً.');
    } else {
      setStatusMsg(`تعذر الحذف: ${error.message}`);
    }
  }

  async function copyPhone(phone: string) {
    if (!phone) return;
    try {
      await navigator.clipboard.writeText(phone);
      setStatusMsg(`تم نسخ الرقم: ${phone}`);
    } catch {
      setStatusMsg(`رقم الهاتف: ${phone}`);
    }
  }

  const goToPage = (page: number) => {
    const bounded = Math.min(totalPages, Math.max(1, page));
    setCurrentPage(bounded);
    scrollBoxRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div dir='rtl' className='space-y-4'>
      <style>{`
        .ratings-custom-scroll::-webkit-scrollbar {
          width: 8px;
        }
        .ratings-custom-scroll::-webkit-scrollbar-track {
          background: rgba(15, 23, 42, 0.65);
          border-radius: 9999px;
        }
        .ratings-custom-scroll::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, rgba(16, 185, 129, 0.55), rgba(59, 130, 246, 0.55));
          border-radius: 9999px;
        }
        .ratings-custom-scroll::-webkit-scrollbar-thumb:hover {
          background: linear-gradient(180deg, rgba(16, 185, 129, 0.85), rgba(59, 130, 246, 0.85));
        }
      `}</style>
      {/* ====== */}
      {/* ====== */}
      {/* ====== */}
      {/* ====== */}
      {/* ====== */}
      {/* الهيدر + شريط الـ Pagination في الأعلى + عداد معروض كام من كام */}
      <div className='rounded-2xl glass-panel border border-white/10 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3'>
        <div className='space-y-1 min-w-0'>
          <div className='flex flex-wrap items-center gap-2'>
            <h1 className='text-lg sm:text-xl font-black text-white'>
              إدارة التقييمات والتعليقات
            </h1>
            <span className='px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs font-extrabold inline-flex items-center gap-1'>
              <Star className='w-3.5 h-3.5 fill-amber-400 text-amber-400' />
              <span>متوسط العام: {analytics.avgStars} / 5</span>
            </span>
          </div>
          <p className='text-xs text-slate-300'>
            متابعة آراء العملاء وبياناتهم وتفاصيل الرحلات مع الرد الفوري والتحكم
            في الظهور.
          </p>
        </div>

        <div className='flex flex-wrap items-center justify-between lg:justify-end gap-2'>
          {statusMsg ? (
            <span className='px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5'>
              <Sparkles className='w-3.5 h-3.5 text-emerald-300 shrink-0' />
              <span>{statusMsg}</span>
            </span>
          ) : null}

          {/* Pagination الكامل + التحكم في عدد العناصر */}
          <div className='flex flex-wrap items-center gap-1.5 bg-slate-950/80 border border-white/10 rounded-2xl p-1.5'>
            <div className='w-[116px] shrink-0'>
              <NiceSelect<number>
                value={pageSize}
                onChange={handlePageSizeChange}
                options={PAGE_SIZE_OPTIONS}
                title='عدد العناصر في الصفحة'
                searchable={false}
                className='block w-full'
                buttonClassName='w-full px-2.5 py-1 rounded-xl bg-slate-900 border border-white/10 text-[11px] font-extrabold text-slate-200 whitespace-nowrap focus:outline-none focus:border-emerald-500/50'
                align='right'
              />
            </div>

            <span className='px-2 text-[11px] font-bold text-slate-300 whitespace-nowrap tabular-nums'>
              عرض{' '}
              <span className='text-emerald-300 font-extrabold'>
                {totalItems === 0 ? 0 : startIndex + 1}–{endIndex}
              </span>{' '}
              من <span className='text-white font-extrabold'>{totalItems}</span>
            </span>

            <button
              type='button'
              disabled={safePage <= 1 || totalItems === 0}
              onClick={() => goToPage(safePage - 1)}
              className='px-2.5 py-1 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1'
            >
              <ChevronRight className='w-3.5 h-3.5' />
              <span>السابق</span>
            </button>

            <div className='hidden sm:flex items-center gap-1'>
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .slice(
                  Math.max(0, safePage - 3),
                  Math.min(totalPages, Math.max(5, safePage + 2)),
                )
                .map((pNum) => (
                  <button
                    key={pNum}
                    type='button'
                    onClick={() => goToPage(pNum)}
                    className={`w-7 h-7 rounded-lg text-xs font-extrabold border transition cursor-pointer tabular-nums ${
                      safePage === pNum
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {pNum}
                  </button>
                ))}
            </div>

            <span className='sm:hidden text-[11px] font-extrabold text-sky-300 px-1.5 tabular-nums'>
              {safePage}/{totalPages}
            </span>

            <button
              type='button'
              disabled={safePage >= totalPages || totalItems === 0}
              onClick={() => goToPage(safePage + 1)}
              className='px-2.5 py-1 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1'
            >
              <span>التالي</span>
              <ChevronLeft className='w-3.5 h-3.5' />
            </button>
          </div>
        </div>
      </div>
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* بوكسات التحليلات بأرقام حقيقية قابلة للفلترة السريعة */}
      <div className='grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5'>
        <button
          type='button'
          onClick={() => setCategoryFilter('all')}
          className={`text-right p-3 rounded-2xl border transition cursor-pointer ${
            categoryFilter === 'all'
              ? 'bg-blue-600/25 border-blue-400 text-white shadow-md'
              : 'glass-panel border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[11px] font-bold text-slate-300'>
            كل التقييمات
          </div>
          <div className='text-2xl font-black mt-0.5 text-white'>
            {analytics.total}
          </div>
        </button>

        <button
          type='button'
          onClick={() => setCategoryFilter('five')}
          className={`text-right p-3 rounded-2xl border transition cursor-pointer ${
            categoryFilter === 'five'
              ? 'bg-emerald-600/25 border-emerald-400 text-white shadow-md'
              : 'glass-panel border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[11px] font-bold text-emerald-200'>
            ممتاز (5 نجوم)
          </div>
          <div className='text-2xl font-black mt-0.5 text-emerald-300'>
            {analytics.fiveStars}
          </div>
        </button>

        <button
          type='button'
          onClick={() => setCategoryFilter('four')}
          className={`text-right p-3 rounded-2xl border transition cursor-pointer ${
            categoryFilter === 'four'
              ? 'bg-sky-600/25 border-sky-400 text-white shadow-md'
              : 'glass-panel border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[11px] font-bold text-sky-200'>
            جيد جداً (4 نجوم)
          </div>
          <div className='text-2xl font-black mt-0.5 text-sky-300'>
            {analytics.fourStars}
          </div>
        </button>

        <button
          type='button'
          onClick={() => setCategoryFilter('low')}
          className={`text-right p-3 rounded-2xl border transition cursor-pointer ${
            categoryFilter === 'low'
              ? 'bg-amber-600/25 border-amber-400 text-white shadow-md'
              : 'glass-panel border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[11px] font-bold text-amber-200'>
            3 نجوم فأقل (ملاحظات)
          </div>
          <div className='text-2xl font-black mt-0.5 text-amber-300'>
            {analytics.lowStars}
          </div>
        </button>

        <button
          type='button'
          onClick={() => setCategoryFilter('unreplied')}
          className={`text-right p-3 rounded-2xl border transition cursor-pointer ${
            categoryFilter === 'unreplied'
              ? 'bg-purple-600/25 border-purple-400 text-white shadow-md'
              : 'glass-panel border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[11px] font-bold text-purple-200'>
            بانتظار رد الإدارة
          </div>
          <div className='text-2xl font-black mt-0.5 text-purple-300'>
            {analytics.unrepliedCount}
          </div>
        </button>

        <button
          type='button'
          onClick={() => setCategoryFilter('hidden')}
          className={`text-right p-3 rounded-2xl border transition cursor-pointer ${
            categoryFilter === 'hidden'
              ? 'bg-rose-600/25 border-rose-400 text-white shadow-md'
              : 'glass-panel border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[11px] font-bold text-rose-200'>
            التقييمات المخفية
          </div>
          <div className='text-2xl font-black mt-0.5 text-rose-300'>
            {analytics.hiddenCount}
          </div>
        </button>
      </div>

      {/* شريط البحث التفصيلي + زر الترتيب جواه + بوكسات التواريخ */}
      <div className='rounded-2xl glass-panel border border-white/10 p-3.5 space-y-3'>
        <div className='flex flex-col md:flex-row items-stretch md:items-center gap-2.5'>
          {/* سيرش بار تفصيلي مدمج مع زر الترتيب */}
          <div className='flex-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 rounded-2xl bg-slate-950/90 border border-white/10 p-1.5 focus-within:border-emerald-400/50 transition-colors'>
            <div className='relative flex-1 flex items-center'>
              <Search className='w-4 h-4 text-slate-400 mr-2.5 shrink-0' />
              <input
                type='search'
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder='ابحث باسم العميل، رقم هاتفه، اسم الكابتن، كود الرحلة، المسار، أو نص التعليق...'
                className='w-full px-2.5 py-1.5 bg-transparent text-xs sm:text-sm text-white placeholder:text-slate-400 focus:outline-none'
              />
            </div>

            <button
              type='button'
              onClick={() =>
                setSortOrder((prev) =>
                  prev === 'newest'
                    ? 'oldest'
                    : prev === 'oldest'
                      ? 'highest'
                      : prev === 'highest'
                        ? 'lowest'
                        : 'newest',
                )
              }
              className='px-3 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-200 border border-emerald-400/35 transition cursor-pointer shrink-0 whitespace-nowrap'
            >
              الترتيب:{' '}
              {sortOrder === 'newest'
                ? 'الأحدث أولاً ↓'
                : sortOrder === 'oldest'
                  ? 'الأقدم أولاً ↑'
                  : sortOrder === 'highest'
                    ? 'الأعلى نجوماً ★'
                    : 'الأقل نجوماً ☆'}
            </button>
          </div>

          {(searchQuery ||
            categoryFilter !== 'all' ||
            timeFilter !== 'all') && (
            <button
              type='button'
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter('all');
                setTimeFilter('all');
              }}
              className='px-3.5 py-2.5 rounded-2xl text-xs font-bold bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10 transition cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0'
            >
              <FilterX className='w-3.5 h-3.5 text-rose-300' />
              <span>مسح الفلاتر</span>
            </button>
          )}
        </div>

        {/* بوكسات التواريخ: الكل / اليوم / الأسبوع / الشهر */}
        <div className='flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.07]'>
          <div className='flex flex-wrap items-center gap-1.5'>
            <span className='text-[11px] font-bold text-slate-400 ml-1'>
              الفترة الزمنية:
            </span>
            {(
              [
                { key: 'all', label: 'الكل' },
                { key: 'today', label: 'اليوم' },
                { key: 'week', label: 'الأسبوع' },
                { key: 'month', label: 'الشهر' },
              ] as { key: TimeFilterKey; label: string }[]
            ).map((tf) => (
              <button
                key={tf.key}
                type='button'
                onClick={() => setTimeFilter(tf.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  timeFilter === tf.key
                    ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                    : 'bg-slate-900/75 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          <span className='text-[11px] text-slate-400 font-semibold'>
            إجمالي المطابق: {totalItems} تقييم
          </span>
        </div>
      </div>

      {/* ==== */}
      {/* ==== */}
      {/* ==== */}
      {/* ==== */}
      {/* ==== */}
      {/* ==== */}
      {/* ==== */}
      {/* ==== */}
      {/* ==== */}
      {/* ==== */}
      {/* ==== */}
      {/* ==== */}
      {/* ==== */}
      {/* ==== */}
      {/* ==== */}
      {/* ==== */}
      {/* ==== */}
      {/* حاوية التقييمات بسكرول بار مريح بدل نزول الصفحة الطويل */}
      {loading ? (
        <div className='rounded-2xl glass-panel border border-white/10 p-5 text-center text-xs text-slate-300'>
          جاري تحميل التقييمات وبيانات العملاء والرحلات...
        </div>
      ) : paginatedRows.length === 0 ? (
        <div className='rounded-2xl glass-panel border border-white/10 p-5 text-center text-xs text-slate-400'>
          لا توجد تقييمات مطابقة لخيارات البحث أو الفلترة الحالية.
        </div>
      ) : (
        <div className='relative rounded-2xl glass-panel border border-white/10 p-1.5 sm:p-2.5'>
          <div
            ref={scrollBoxRef}
            onScroll={(e) => setShowScrollTop(e.currentTarget.scrollTop > 140)}
            className='ratings-custom-scroll max-h-[300px] sm:max-h-[360px] lg:max-h-[400px] overflow-y-auto overscroll-contain pl-1 space-y-2'
          >
            {paginatedRows.map((r, idx) => (
              <article
                key={r.id}
                className={`rounded-xl bg-slate-900/85 border p-2.5 sm:p-3 space-y-2 text-xs transition ${
                  r.is_hidden
                    ? 'border-rose-500/35 opacity-85'
                    : r.stars <= 3
                      ? 'border-amber-500/30 hover:border-amber-400/50'
                      : 'border-white/10 hover:border-emerald-400/35'
                }`}
              >
                {/* ====================== */}
                {/* ====================== */}
                {/* ====================== */}
                {/* ====================== */}
                {/* ====================== */}
                {/* ====================== */}
                {/* ====================== */}
                {/* ====================== */}
                {/* الصف العلوي: الترتيب + النجوم + التاريخ + أزرار الإخفاء والحذف */}
                <div className='flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/[0.07]'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='px-2 py-0.5 rounded-md bg-white/[0.07] text-slate-300 font-extrabold'>
                      #{startIndex + idx + 1}
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-black ${
                        r.stars >= 4
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-400/30'
                          : 'bg-rose-500/15 text-rose-200 border border-rose-400/30'
                      }`}
                    >
                      <Star className='w-3.5 h-3.5 fill-amber-400 text-amber-400' />
                      <span>{r.stars} / 5</span>
                    </span>

                    {r.trackingCode ? (
                      <span
                        dir='ltr'
                        className='px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/30 text-sky-200 font-bold'
                      >
                        #{r.trackingCode}
                      </span>
                    ) : null}

                    <span className='px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-400/25 text-emerald-200 font-bold'>
                      {r.rideTypeLabel}
                    </span>
                    {/* ============== */}
                    {/* ============== */}
                    {/* ============== */}
                    {/* ============== */}
                    {/* ============== */}
                    {(() => {
                      const createdDate = new Date(r.created_at);
                      const isValidDate = !Number.isNaN(createdDate.getTime());

                      const dateLabel = isValidDate
                        ? createdDate.toLocaleDateString('ar-EG-u-nu-latn', {
                            weekday: 'short',
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })
                        : '--';

                      const timeLabel = isValidDate
                        ? createdDate.toLocaleTimeString('en-US', {
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: true,
                          })
                        : '--:--';

                      return (
                        <div className='inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border text-[10px] tabular-nums whitespace-nowrap bg-slate-900/90 border-white/15'>
                          <span className='inline-flex items-center gap-1 font-bold text-sky-300'>
                            <Calendar className='w-3 h-3 shrink-0 text-sky-400' />
                            <span>{dateLabel}</span>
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
                    {/* =========== */}
                    {/* =========== */}
                    {/* =========== */}
                    {/* =========== */}
                    {/* =========== */}
                    {/* =========== */}
                    {/* =========== */}
                    {/* =========== */}
                    {r.is_hidden ? (
                      <span className='px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/35 text-rose-200 font-extrabold'>
                        مخفي عن الجمهور
                      </span>
                    ) : null}
                  </div>

                  <div className='flex items-center gap-2'>
                    <button
                      type='button'
                      onClick={() => void handleToggleHide(r)}
                      className='px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-slate-200 font-bold inline-flex items-center gap-1 cursor-pointer transition'
                    >
                      {r.is_hidden ? (
                        <>
                          <Eye className='w-3.5 h-3.5 text-emerald-300' />
                          <span>إظهار</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className='w-3.5 h-3.5 text-amber-300' />
                          <span>إخفاء</span>
                        </>
                      )}
                    </button>

                    <button
                      type='button'
                      onClick={() => void handleDeleteRating(r.id)}
                      className='px-3 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-400/30 text-rose-200 font-bold inline-flex items-center gap-1 cursor-pointer transition'
                    >
                      <Trash2 className='w-3.5 h-3.5' />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>

                {/* بيانات العميل + بيانات الكابتن والرحلة */}
                <div className='grid grid-cols-1 md:grid-cols-2 gap-2.5'>
                  {/* بطاقة العميل صاحب التقييم */}
                  <div className='rounded-xl bg-slate-950/75 border border-white/[0.07] p-3 space-y-1.5'>
                    <div className='flex items-center justify-between gap-2'>
                      <span className='text-[11px] font-extrabold text-sky-300 inline-flex items-center gap-1'>
                        <User className='w-3.5 h-3.5' />
                        <span>العميل كاتب التقييم</span>
                      </span>

                      {r.customerPhone ? (
                        <div className='flex items-center gap-1'>
                          <button
                            type='button'
                            onClick={() => void copyPhone(r.customerPhone)}
                            title='نسخ رقم العميل'
                            className='p-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer'
                          >
                            <Copy className='w-3 h-3' />
                          </button>
                          <a
                            href={`tel:${r.customerPhone}`}
                            className='px-2 py-0.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-200 font-bold inline-flex items-center gap-1'
                          >
                            <Phone className='w-3 h-3' />
                            <span dir='ltr'>{r.customerPhone}</span>
                          </a>
                        </div>
                      ) : null}
                    </div>

                    <div className='font-black text-white text-sm'>
                      {r.customerName}
                    </div>

                    {r.customerEmail ? (
                      <div
                        dir='ltr'
                        className='text-[11px] text-slate-400 inline-flex items-center gap-1 truncate max-w-full'
                      >
                        <Mail className='w-3 h-3 text-slate-500 shrink-0' />
                        <span className='truncate'>{r.customerEmail}</span>
                      </div>
                    ) : null}
                  </div>

                  {/* بطاقة الكابتن وتفاصيل الرحلة */}
                  <div className='rounded-xl bg-slate-950/75 border border-white/[0.07] p-3 space-y-1.5'>
                    <div className='flex items-center justify-between gap-2'>
                      <span className='text-[11px] font-extrabold text-emerald-300 inline-flex items-center gap-1'>
                        <Car className='w-3.5 h-3.5' />
                        <span>الكابتن وتفاصيل الرحلة</span>
                      </span>

                      {r.priceEgp !== null ? (
                        <span className='px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-extrabold'>
                          {r.priceEgp} ج.م
                        </span>
                      ) : null}
                    </div>

                    <div className='flex flex-wrap items-center justify-between gap-1'>
                      <span className='font-bold text-slate-100'>
                        {r.driverName}
                      </span>
                      {r.vehicleInfo ? (
                        <span className='text-[11px] text-slate-400'>
                          {r.vehicleInfo}
                        </span>
                      ) : null}
                    </div>

                    <div className='text-[11px] text-slate-300 flex items-start gap-1'>
                      <MapPin className='w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5' />
                      <span className='line-clamp-1'>{r.routeText}</span>
                    </div>
                  </div>
                </div>

                {/* نص تعليق العميل */}
                <div className='rounded-xl bg-slate-950/90 border border-white/10 p-3 flex items-start gap-2'>
                  <Route className='w-4 h-4 text-blue-400 shrink-0 mt-0.5' />
                  <p className='text-white font-semibold leading-relaxed'>
                    {r.comment || 'بدون تعليق نصي (تقييم بالنجوم فقط)'}
                  </p>
                </div>

                {/* حقل رد الإدارة */}
                <div className='flex flex-col sm:flex-row items-stretch sm:items-center gap-2'>
                  <input
                    type='text'
                    value={repliesDraft[r.id] || ''}
                    onChange={(e) =>
                      setRepliesDraft((prev) => ({
                        ...prev,
                        [r.id]: e.target.value,
                      }))
                    }
                    placeholder='اكتب رد الإدارة الرسمي على تقييم العميل...'
                    className='flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-400'
                  />
                  <button
                    type='button'
                    disabled={savingReplyId === r.id}
                    onClick={() => void handleSaveReply(r.id)}
                    className='px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition shrink-0'
                  >
                    <MessageSquareReply className='w-3.5 h-3.5' />
                    <span>
                      {savingReplyId === r.id ? 'جاري الحفظ...' : 'حفظ الرد'}
                    </span>
                  </button>
                </div>
              </article>
            ))}
          </div>

          {/* زر العودة لأعلى حاوية التقييمات */}
          {showScrollTop ? (
            <button
              type='button'
              onClick={() =>
                scrollBoxRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
              }
              aria-label='العودة لأول التقييمات'
              className='absolute bottom-5 left-5 z-20 p-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white shadow-xl border border-emerald-300/30 cursor-pointer transition'
            >
              <ArrowUp className='w-4 h-4' />
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
