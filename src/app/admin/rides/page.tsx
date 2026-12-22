'use client';
import { NiceSelect, type NiceSelectOption } from '@/components/NiceSelect';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  SlidersHorizontal,
  X,
  CalendarClock,
  UserCheck,
  MapPin,
  ExternalLink,
  Package,
  ShoppingBag,
  Users,
  ChevronRight,
  ChevronLeft,
  Clock,
  Banknote,
  Repeat,
  ShieldCheck,
  PhoneCall,
  MessageCircle,
  RefreshCw,
  Copy,
  Check,
  Calendar,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface ProfileMini {
  full_name?: string | null;
  phone?: string | null;
}

interface DriverMini {
  id?: string;
  user_id?: string | null;
  vehicle_type?: string | null;
  vehicle_plate?: string | null;
  profiles?: ProfileMini | ProfileMini[] | null;
}

interface VillageMini {
  name?: string | null;
}

interface RideLogRow {
  id: string;
  tracking_code: string;
  village_id: string;
  customer_id: string;
  driver_id: string | null;
  ride_type: 'passenger' | 'parcel' | 'home_orders' | string;
  pickup_address: string;
  pickup_landmark: string | null;
  dropoff_address: string;
  offered_price_egp: number;
  final_price_egp: number | null;
  round_trip_wait10: boolean;
  wait_minutes: number;
  change_note: string;
  beneficiary_name: string | null;
  beneficiary_phone: string | null;
  for_other_name: string | null;
  for_other_phone: string | null;
  delivery_pin: string | null;
  status: string;
  scheduled_for: string | null;
  home_order_details: string | null;
  cancel_reason: string | null;
  driver_note: string | null;
  created_at: string;
  villages: VillageMini | VillageMini[] | null;
  customer: ProfileMini | ProfileMini[] | null;
  driver: DriverMini | DriverMini[] | null;
}
// =============
// =============
// =============
type AddressSide = 'both' | 'pickup' | 'dropoff';

const addressSideOptions: NiceSelectOption<AddressSide>[] = [
  { value: 'both', label: 'بداية أو نهاية' },
  { value: 'pickup', label: 'نقطة البداية' },
  { value: 'dropoff', label: 'نقطة النهاية' },
];
// =============
// =============
// =============
type RideTypeFilter = 'all' | 'passenger' | 'parcel' | 'home_orders';

const rideTypeOptions: NiceSelectOption<RideTypeFilter>[] = [
  { value: 'all', label: 'كل الأنواع' },
  { value: 'passenger', label: 'ركاب' },
  { value: 'parcel', label: 'أمانة' },
  { value: 'home_orders', label: 'طلبات البيت' },
];
// =============
// =============
// =============
// =============
// =============
// =============
const rideStatusOptions: NiceSelectOption<string>[] = [
  { value: 'all', label: 'كل الحالات' },
  { value: 'open', label: 'مفتوحة' },
  { value: 'accepted', label: 'تم القبول' },
  { value: 'arrived', label: 'السائق وصل' },
  { value: 'in_progress', label: 'جارية الآن' },
  { value: 'completed', label: 'مكتملة' },
  { value: 'cancelled', label: 'ملغاة' },
  { value: 'expired', label: 'منتهية' },
];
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
// =============
// =============
// =============
// =============
// =============
// const ITEMS_PER_PAGE = 5;

function parseAddressWithMap(raw: string): {
  cleanText: string;
  mapUrl: string | null;
} {
  const input = String(raw || '').trim();
  if (!input) return { cleanText: 'غير محدد', mapUrl: null };

  const urlMatch = input.match(/https?:\/\/[^\s|]+/i);
  const mapUrl = urlMatch ? urlMatch[0].trim() : null;

  const cleanText =
    input
      .replace(/https?:\/\/[^\s|]+/gi, '')
      .replace(/📍/g, '')
      .replace(/\|/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'موقع محدد على الخريطة';

  return { cleanText, mapUrl };
}

// =================
// =================
// =================
// =================
// =================
function isWithinTimeRange(
  isoDateStr: string | null | undefined,
  range: 'all' | 'today' | 'week' | 'month' | 'year',
): boolean {
  if (range === 'all') return true;
  if (!isoDateStr) return false;

  const targetTime = new Date(isoDateStr).getTime();
  if (Number.isNaN(targetTime)) return false;

  const now = new Date();
  let startThreshold: number;

  if (range === 'today') {
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      0,
      0,
      0,
      0,
    );
    startThreshold = startOfToday.getTime();
  } else if (range === 'week') {
    // آخر 7 أيام من الآن
    startThreshold = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  } else if (range === 'month') {
    const startOfMonth = new Date(
      now.getFullYear(),
      now.getMonth(),
      1,
      0,
      0,
      0,
      0,
    );
    startThreshold = startOfMonth.getTime();
  } else {
    // السنة الحالية
    const startOfYear = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
    startThreshold = startOfYear.getTime();
  }

  return targetTime >= startThreshold;
}
// =================
// =================
// =================
// =================
// =================

function getVillageName(villages: RideLogRow['villages']): string {
  if (!villages) return 'غير محدد';
  if (Array.isArray(villages)) return villages[0]?.name || 'غير محدد';
  return villages.name || 'غير محدد';
}

function extractCustomerInfo(customer: RideLogRow['customer']): {
  name: string;
  phone: string;
} {
  const c = Array.isArray(customer) ? customer[0] : customer;
  return {
    name: c?.full_name?.trim() || 'عميل',
    phone: c?.phone?.trim() || '',
  };
}

function extractDriverInfo(driver: RideLogRow['driver']): {
  name: string;
  phone: string;
  vehicle: string;
} {
  const d = Array.isArray(driver) ? driver[0] : driver;
  if (!d) return { name: '', phone: '', vehicle: '' };
  const p = Array.isArray(d.profiles) ? d.profiles[0] : d.profiles;
  const vehicleParts = [d.vehicle_type, d.vehicle_plate]
    .map((x) => (x || '').trim())
    .filter(Boolean);

  return {
    name: p?.full_name?.trim() || 'سائق',
    phone: p?.phone?.trim() || '',
    vehicle: vehicleParts.join(' • '),
  };
}

function formatEgyptWhatsAppUrl(rawPhone: string): string | null {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('20')) return `https://wa.me/${digits}`;
  if (digits.startsWith('0')) return `https://wa.me/2${digits}`;
  return `https://wa.me/20${digits}`;
}

function getTypeMeta(rideType: string) {
  switch (rideType) {
    case 'home_orders':
      return {
        label: 'طلبات البيت',
        badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
        Icon: ShoppingBag,
      };
    case 'parcel':
      return {
        label: 'أمانة',
        badgeCls: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
        Icon: Package,
      };
    default:
      return {
        label: 'ركاب',
        badgeCls: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
        Icon: Users,
      };
  }
}
// ====
// ====
// ====
// ====
const formatRideTiming = (value?: string | null) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return {
    dateLabel: date.toLocaleDateString('ar-EG-u-nu-latn', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric', // <-- أضفنا السنة هنا
    }),
    timeLabel: date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }),
  };
};
// ====
// ====
// ====
// ====
// ====
function getStatusMeta(status: string) {
  const s = String(status || '').toLowerCase();
  switch (s) {
    case 'completed':
      return {
        label: 'مكتملة',
        cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
      };
    case 'open':
      return {
        label: 'مفتوحة',
        cls: 'bg-blue-500/15 text-blue-300 border-blue-500/35',
      };
    case 'accepted':
    case 'arrived':
    case 'in_progress':
      return {
        label:
          s === 'arrived'
            ? 'السائق وصل'
            : s === 'in_progress'
              ? 'جارية الآن'
              : 'تم القبول',
        cls: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
      };
    case 'cancelled':
      return {
        label: 'ملغاة',
        cls: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
      };
    case 'expired':
      return {
        label: 'منتهية',
        cls: 'bg-slate-800 text-slate-300 border-slate-700',
      };
    default:
      return {
        label: status || 'غير معروف',
        cls: 'bg-slate-800 text-slate-300 border-slate-700',
      };
  }
}

export default function AdminRidesLogPage() {
  const [rides, setRides] = useState<RideLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // البحث والفلترة والباجينيشن
  const [searchQuery, setSearchQuery] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [onlyScheduled, setOnlyScheduled] = useState(false);
  const [onlyBeneficiary, setOnlyBeneficiary] = useState(false);
  const [selectedBeneficiaryKey, setSelectedBeneficiaryKey] = useState('all');

  const [priceMode, setPriceMode] = useState<'range' | 'exact'>('range');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [exactPrice, setExactPrice] = useState('');
  // ==============
  // ==============
  // ==============
  const [pageSize, setPageSize] = useState<number>(5);

  const pageSizeOptions: NiceSelectOption<string>[] = [
    { value: '5', label: '5 / صفحة' },
    { value: '10', label: '10 / صفحة' },
    { value: '20', label: '20 / صفحة' },
    { value: '50', label: '50 / صفحة' },
  ];
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============

  // ==============
  // ==============
  // ==============
  // ==============
  // ==============
  // ==============

  const [addressSide, setAddressSide] = useState<'both' | 'pickup' | 'dropoff'>(
    'both',
  );
  const [addressFilterText, setAddressFilterText] = useState('');
  const [typeFilter, setTypeFilter] = useState<
    'all' | 'passenger' | 'parcel' | 'home_orders'
  >('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  // فلتر النطاق الزمني (كل الوقت / اليوم / الأسبوع / الشهر / السنة)
  const [timeRange, setTimeRange] = useState<
    'all' | 'today' | 'week' | 'month' | 'year'
  >('all');

  const fetchRidesLog = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg(null);

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('rides')
        .select(
          `
          id,
          tracking_code,
          village_id,
          customer_id,
          driver_id,
          ride_type,
          pickup_address,
          pickup_landmark,
          dropoff_address,
          offered_price_egp,
          final_price_egp,
          round_trip_wait10,
          wait_minutes,
          change_note,
          beneficiary_name,
          beneficiary_phone,
          for_other_name,
          for_other_phone,
          delivery_pin,
          status,
          scheduled_for,
          home_order_details,
          cancel_reason,
          driver_note,
          created_at,
          villages:village_id ( name ),
          customer:customer_id ( full_name, phone ),
          driver:driver_id ( id, user_id, vehicle_type, vehicle_plate, profiles:user_id ( full_name, phone ) )
        `,
        )
        .order('created_at', { ascending: false });

      if (error) {
        setErrorMsg(error.message || 'تعذر جلب سجل الرحلات.');
      } else {
        setRides((data as RideLogRow[]) || []);
      }
    } catch {
      setErrorMsg('حدث خطأ أثناء تحميل سجل الرحلات.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchRidesLog(false);
  }, [fetchRidesLog]);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? null : prev));
      }, 1600);
    } catch {
      // تجاهل خطأ الحافظة في البيئات المقيدة
    }
  };

  const beneficiaryStats = useMemo(() => {
    const map = new Map<
      string,
      { key: string; name: string; phone: string; count: number }
    >();

    for (const r of rides) {
      if (!isWithinTimeRange(r.created_at, timeRange)) continue;

      const bName = (r.beneficiary_name || r.for_other_name || '').trim();
      const bPhone = (r.beneficiary_phone || r.for_other_phone || '').trim();
      if (!bName && !bPhone) continue;

      const key = `${bName.toLowerCase()}|${bPhone}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
          key,
          name: bName || 'بدون اسم',
          phone: bPhone,
          count: 1,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [rides, timeRange]);

  const filteredRides = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const addrQ = addressFilterText.trim().toLowerCase();
    const minP = minPrice !== '' ? Number(minPrice) : null;
    const maxP = maxPrice !== '' ? Number(maxPrice) : null;
    const exactP = exactPrice !== '' ? Number(exactPrice) : null;

    return rides.filter((ride) => {
      // 0. فلتر الوقت (اليوم / الأسبوع / الشهر / السنة / كل الوقت)
      if (!isWithinTimeRange(ride.created_at, timeRange)) return false;

      const effectivePrice = Number(
        ride.final_price_egp ?? ride.offered_price_egp ?? 0,
      );
      const bName = (ride.beneficiary_name || ride.for_other_name || '').trim();
      const bPhone = (
        ride.beneficiary_phone ||
        ride.for_other_phone ||
        ''
      ).trim();
      const bKey = `${bName.toLowerCase()}|${bPhone}`;
      const villageName = getVillageName(ride.villages);
      const cust = extractCustomerInfo(ride.customer);
      const drv = extractDriverInfo(ride.driver);

      if (onlyScheduled && !ride.scheduled_for) return false;
      if (onlyBeneficiary && !bName && !bPhone) return false;
      if (selectedBeneficiaryKey !== 'all' && bKey !== selectedBeneficiaryKey) {
        return false;
      }
      if (typeFilter !== 'all' && ride.ride_type !== typeFilter) return false;
      if (
        statusFilter !== 'all' &&
        String(ride.status).toLowerCase() !== statusFilter
      ) {
        return false;
      }

      if (priceMode === 'exact' && exactP !== null && !Number.isNaN(exactP)) {
        if (effectivePrice !== exactP) return false;
      } else if (priceMode === 'range') {
        if (minP !== null && !Number.isNaN(minP) && effectivePrice < minP) {
          return false;
        }
        if (maxP !== null && !Number.isNaN(maxP) && effectivePrice > maxP) {
          return false;
        }
      }

      if (addrQ) {
        const pickupClean = parseAddressWithMap(
          ride.pickup_address,
        ).cleanText.toLowerCase();
        const dropoffClean = parseAddressWithMap(
          ride.dropoff_address,
        ).cleanText.toLowerCase();

        if (addressSide === 'pickup' && !pickupClean.includes(addrQ)) {
          return false;
        }
        if (addressSide === 'dropoff' && !dropoffClean.includes(addrQ)) {
          return false;
        }
        if (
          addressSide === 'both' &&
          !pickupClean.includes(addrQ) &&
          !dropoffClean.includes(addrQ)
        ) {
          return false;
        }
      }

      if (q) {
        const blob = [
          ride.tracking_code,
          villageName,
          cust.name,
          cust.phone,
          drv.name,
          drv.phone,
          drv.vehicle,
          ride.ride_type === 'home_orders'
            ? 'طلبات البيت'
            : ride.ride_type === 'parcel'
              ? 'امانة أمانة طرد'
              : 'ركاب توصيل',
          ride.pickup_address,
          ride.pickup_landmark,
          ride.dropoff_address,
          ride.home_order_details,
          bName,
          bPhone,
          ride.delivery_pin,
          ride.change_note,
          ride.cancel_reason,
          ride.driver_note,
          String(effectivePrice),
          ride.status,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (!blob.includes(q)) return false;
      }

      return true;
    });
  }, [
    rides,
    timeRange,
    searchQuery,
    onlyScheduled,
    onlyBeneficiary,
    selectedBeneficiaryKey,
    typeFilter,
    statusFilter,
    priceMode,
    minPrice,
    maxPrice,
    exactPrice,
    addressSide,
    addressFilterText,
  ]);

  // =============
  // =============
  // =============
  // =============
  // =============
  // =============
  useEffect(() => {
    if (
      selectedBeneficiaryKey !== 'all' &&
      !beneficiaryStats.some((b) => b.key === selectedBeneficiaryKey)
    ) {
      setSelectedBeneficiaryKey('all');
    }
  }, [beneficiaryStats, selectedBeneficiaryKey]);
  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    onlyScheduled,
    onlyBeneficiary,
    selectedBeneficiaryKey,
    typeFilter,
    statusFilter,
    priceMode,
    minPrice,
    maxPrice,
    exactPrice,
    addressSide,
    addressFilterText,
  ]);
  // =============
  // =============
  // =============
  // =============
  // =============
  const totalPages = Math.max(1, Math.ceil(filteredRides.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRides = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRides.slice(start, start + pageSize);
  }, [filteredRides, safePage, pageSize]);
  // ====
  // ====
  // ====
  // ====
  // ====
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (timeRange !== 'all') count++;
    if (onlyScheduled) count++;
    if (onlyBeneficiary) count++;
    if (selectedBeneficiaryKey !== 'all') count++;
    if (typeFilter !== 'all') count++;
    if (statusFilter !== 'all') count++;
    if (priceMode === 'exact' && exactPrice !== '') count++;
    if (priceMode === 'range' && (minPrice !== '' || maxPrice !== '')) count++;
    if (addressFilterText.trim() !== '') count++;
    return count;
  }, [
    timeRange,
    onlyScheduled,
    onlyBeneficiary,
    selectedBeneficiaryKey,
    typeFilter,
    statusFilter,
    priceMode,
    exactPrice,
    minPrice,
    maxPrice,
    addressFilterText,
  ]);

  const resetAllFilters = () => {
    setTimeRange('all');
    setSearchQuery('');
    setOnlyScheduled(false);
    setOnlyBeneficiary(false);
    setSelectedBeneficiaryKey('all');
    setTypeFilter('all');
    setStatusFilter('all');
    setPriceMode('range');
    setMinPrice('');
    setMaxPrice('');
    setExactPrice('');
    setAddressSide('both');
    setAddressFilterText('');
    setCurrentPage(1);
  };

  return (
    <div className='rounded-2xl glass-panel border border-blue-500/20 p-3.5 sm:p-5 space-y-4 text-slate-100'>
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
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* الهيدر + الباجينيشن العلوي (عدد عناصر متغير/صفحة + سكرول أفقي للأرقام) */}
      <div className='flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 pb-3 border-b border-slate-800'>
        <div className='flex items-center justify-between gap-2.5'>
          <div className='flex items-center gap-2.5'>
            <div className='w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600/25 to-emerald-500/20 border border-blue-400/30 flex items-center justify-center shrink-0'>
              <Clock className='w-4 h-4 text-blue-300' />
            </div>
            <div>
              <h1 className='text-base sm:text-lg font-extrabold text-white'>
                سجل الرحلات والطلبات
              </h1>
              <p className='text-[11px] text-slate-400'>
                معروض{' '}
                <span className='text-emerald-300 font-bold'>
                  {paginatedRides.length}
                </span>{' '}
                من{' '}
                <span className='text-blue-300 font-bold'>
                  {filteredRides.length}
                </span>{' '}
                (صفحة {safePage} من {totalPages} • {pageSize}/صفحة)
              </p>
            </div>
          </div>

          <button
            type='button'
            onClick={() => void fetchRidesLog(true)}
            disabled={refreshing}
            className='px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60'
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-emerald-300 ${refreshing ? 'animate-spin' : ''}`}
            />
            <span className='hidden sm:inline'>تحديث</span>
          </button>
        </div>

        {filteredRides.length > 0 && (
          <div className='flex flex-wrap items-center gap-2'>
            <div className='w-28 shrink-0'>
              <NiceSelect<string>
                value={String(pageSize)}
                onChange={(val) => {
                  setPageSize(Number(val));
                  setCurrentPage(1);
                }}
                options={pageSizeOptions}
                title='عدد العناصر في الصفحة'
                placeholder='العدد...'
                searchable={false}
                className='block w-full'
                buttonClassName='w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200 outline-none'
                align='right'
              />
            </div>

            <div className='flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-xl p-1 max-w-full'>
              <button
                type='button'
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className='px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-blue-600/30 disabled:opacity-40 disabled:pointer-events-none text-slate-200 text-xs font-bold flex items-center gap-1 transition cursor-pointer shrink-0'
              >
                <ChevronRight className='w-3.5 h-3.5' />
                <span className='hidden sm:inline'>السابق</span>
              </button>

              <div className='flex items-center gap-1 overflow-x-auto max-w-[190px] sm:max-w-[290px] px-1 py-0.5'>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                  (pageNum) => {
                    const active = pageNum === safePage;
                    return (
                      <button
                        key={pageNum}
                        type='button'
                        onClick={() => setCurrentPage(pageNum)}
                        className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-extrabold transition shrink-0 cursor-pointer ${
                          active
                            ? 'bg-gradient-to-r from-blue-600 to-emerald-600 text-white'
                            : 'bg-slate-800/60 hover:bg-slate-800 text-slate-300'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  },
                )}
              </div>

              <button
                type='button'
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                disabled={safePage >= totalPages}
                className='px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-emerald-600/30 disabled:opacity-40 disabled:pointer-events-none text-slate-200 text-xs font-bold flex items-center gap-1 transition cursor-pointer shrink-0'
              >
                <span className='hidden sm:inline'>التالي</span>
                <ChevronLeft className='w-3.5 h-3.5' />
              </button>
            </div>
          </div>
        )}
      </div>
      {/* ========== */}
      {/* ========== */}
      {/* ========== */}
      {/* ========== */}
      {/* ========== */}
      {/* ========== */}
      {/* ========== */}
      {/* ========== */}
      {/* ========== */}
      {/* ========== */}
      {/* ========== */}
      {/* ========== */}
      {/* فلتر الوقت السريع (كل الوقت / اليوم / الأسبوع / الشهر / السنة) */}
      <div className='flex items-center gap-1.5 overflow-x-auto pb-1'>
        {(
          [
            { id: 'all', label: 'كل الوقت' },
            { id: 'today', label: 'اليوم' },
            { id: 'week', label: 'الأسبوع' },
            { id: 'month', label: 'الشهر' },
            { id: 'year', label: 'السنة' },
          ] as const
        ).map((item) => {
          const isSelected = timeRange === item.id;
          return (
            <button
              key={item.id}
              type='button'
              onClick={() => setTimeRange(item.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition shrink-0 cursor-pointer ${
                isSelected
                  ? 'bg-gradient-to-r from-blue-600/80 to-emerald-600/80 border-blue-300/50 text-white'
                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {/* ========== */}
      {/* ========== */}
      {/* ========== */}
      {/* ========== */}
      {/* ========== */}
      {/* السيرش بار + أيقونات الفلترة السريعة */}
      <div className='space-y-3'>
        <div className='flex flex-wrap items-center gap-2'>
          {/* ============= */}
          {/* ============= */}
          {/* ============= */}
          {/* ============= */}
          <div className='relative flex-1 min-w-0 sm:min-w-[210px]'>
            <Search className='w-4 h-4 text-blue-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none' />
            <input
              type='text'
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              title='بحث بالكود، العنوان، القرية، العميل، السائق، المستفيد، التفاصيل ...'
              placeholder='بحث بالكود، العنوان، القرية، العميل، السائق، المستفيد، التفاصيل ...'
              className='w-full pr-9 pl-8 py-2 rounded-xl bg-slate-900 border border-slate-700/80 focus:border-blue-500 text-white text-xs sm:text-sm placeholder:text-[8px] sm:placeholder:text-xs placeholder:tracking-tight outline-none transition'
            />
            {searchQuery ? (
              <button
                type='button'
                onClick={() => setSearchQuery('')}
                className='absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-400 cursor-pointer'
                title='مسح البحث'
              >
                <X className='w-4 h-4' />
              </button>
            ) : null}
          </div>
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          <button
            type='button'
            onClick={() => setOnlyScheduled((prev) => !prev)}
            className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
              onlyScheduled
                ? 'bg-blue-600/25 border-blue-400 text-blue-200'
                : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:border-blue-500/50'
            }`}
          >
            <CalendarClock className='w-3.5 h-3.5 text-blue-400' />
            <span>حجز مسبق</span>
          </button>

          <button
            type='button'
            onClick={() => setOnlyBeneficiary((prev) => !prev)}
            className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
              onlyBeneficiary || selectedBeneficiaryKey !== 'all'
                ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:border-emerald-500/50'
            }`}
          >
            <UserCheck className='w-3.5 h-3.5 text-emerald-400' />
            <span>المستفيدين</span>
            <span className='px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-black'>
              {beneficiaryStats.reduce((acc, item) => acc + item.count, 0)}
            </span>
          </button>

          <button
            type='button'
            onClick={() => setShowAdvancedFilters((prev) => !prev)}
            className={`px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
              showAdvancedFilters || activeFiltersCount > 0
                ? 'bg-gradient-to-r from-blue-600/25 to-emerald-600/25 border-blue-400/60 text-white'
                : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:border-slate-500'
            }`}
          >
            <SlidersHorizontal className='w-3.5 h-3.5 text-emerald-300' />
            <span>فلاتر متقدمة</span>
            {activeFiltersCount > 0 ? (
              <span className='px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black'>
                {activeFiltersCount}
              </span>
            ) : null}
          </button>

          {activeFiltersCount > 0 ? (
            <button
              type='button'
              onClick={resetAllFilters}
              className='px-2.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 hover:bg-rose-500/25 text-rose-300 text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer'
            >
              <X className='w-3.5 h-3.5' />
              <span>تصفير</span>
            </button>
          ) : null}
        </div>

        {/* عداد المستفيدين عند الضغط على أيقونة المستفيدين */}
        {(onlyBeneficiary || selectedBeneficiaryKey !== 'all') &&
        beneficiaryStats.length > 0 ? (
          <div className='p-2.5 sm:p-3 rounded-xl bg-emerald-950/25 border border-emerald-500/25 flex flex-wrap items-center gap-2'>
            <span className='text-[11px] font-bold text-emerald-300 flex items-center gap-1'>
              <UserCheck className='w-3.5 h-3.5' /> عدد مرات الطلب للمستفيد:
            </span>
            <button
              type='button'
              onClick={() => setSelectedBeneficiaryKey('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                selectedBeneficiaryKey === 'all'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              الكل ({beneficiaryStats.reduce((s, x) => s + x.count, 0)})
            </button>
            {beneficiaryStats.map((b) => (
              <button
                key={b.key}
                type='button'
                onClick={() =>
                  setSelectedBeneficiaryKey((prev) =>
                    prev === b.key ? 'all' : b.key,
                  )
                }
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 border transition cursor-pointer ${
                  selectedBeneficiaryKey === b.key
                    ? 'bg-emerald-600/30 border-emerald-400 text-white'
                    : 'bg-slate-900/90 border-slate-700 text-slate-200 hover:border-emerald-500/50'
                }`}
              >
                <span>{b.name}</span>
                {b.phone ? (
                  <span dir='ltr' className='text-slate-400 text-[10px]'>
                    ({b.phone})
                  </span>
                ) : null}
                <span className='px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-300 font-black'>
                  {b.count} مرة
                </span>
              </button>
            ))}
          </div>
        ) : null}

        {/* لوحة الفلترة المتقدمة */}
        {showAdvancedFilters ? (
          <div className='p-3.5 rounded-xl bg-slate-900/95 border border-blue-500/25 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs'>
            <div className='space-y-2 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800'>
              <div className='flex items-center justify-between'>
                <span className='font-bold text-emerald-300 flex items-center gap-1'>
                  <Banknote className='w-3.5 h-3.5' /> فلتر السعر (جنيه)
                </span>
                <div className='flex rounded-lg overflow-hidden border border-slate-700'>
                  <button
                    type='button'
                    onClick={() => setPriceMode('range')}
                    className={`px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                      priceMode === 'range'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-900 text-slate-400'
                    }`}
                  >
                    رينج
                  </button>
                  <button
                    type='button'
                    onClick={() => setPriceMode('exact')}
                    className={`px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                      priceMode === 'exact'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-900 text-slate-400'
                    }`}
                  >
                    مباشر
                  </button>
                </div>
              </div>

              {priceMode === 'range' ? (
                <div className='flex items-center gap-2'>
                  <input
                    type='number'
                    min={0}
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                    placeholder='من'
                    className='w-1/2 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white outline-none'
                  />
                  <input
                    type='number'
                    min={0}
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    placeholder='إلى'
                    className='w-1/2 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white outline-none'
                  />
                </div>
              ) : (
                <input
                  type='number'
                  min={0}
                  value={exactPrice}
                  onChange={(e) => setExactPrice(e.target.value)}
                  placeholder='سعر محدد (مثال 21)'
                  className='w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white outline-none'
                />
              )}
            </div>
            {/* =================== */}
            {/* =================== */}
            {/* =================== */}
            {/* =================== */}
            {/* =================== */}
            {/* =================== */}
            {/* =================== */}
            <div className='space-y-2 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800'>
              <div className='flex items-center justify-between gap-2'>
                <span className='font-bold text-blue-300 flex items-center gap-1 shrink-0'>
                  <MapPin className='w-3.5 h-3.5' /> فلتر العنوان
                </span>

                <div className='w-36 shrink-0'>
                  <NiceSelect<AddressSide>
                    value={addressSide}
                    onChange={(val) => setAddressSide(val)}
                    options={addressSideOptions}
                    title='نطاق فلتر العنوان'
                    placeholder='اختر النطاق...'
                    searchable={false}
                    className='block w-full'
                    buttonClassName='w-full px-2 py-0.5 rounded-lg bg-slate-900 border border-slate-700 text-[10px] text-slate-200 outline-none'
                    align='right'
                  />
                </div>
              </div>

              <input
                type='text'
                value={addressFilterText}
                onChange={(e) => setAddressFilterText(e.target.value)}
                placeholder='اسم مكان أو علامة مميزة...'
                className='w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white outline-none'
              />
            </div>
            {/* ======================== */}
            {/* ======================== */}
            {/* ======================== */}
            {/* ======================== */}
            {/* ======================== */}
            {/* ======================== */}
            <div className='space-y-2 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800'>
              <span className='font-bold text-slate-200 block'>نوع الطلب</span>
              <NiceSelect<RideTypeFilter>
                value={typeFilter}
                onChange={(val) => setTypeFilter(val)}
                options={rideTypeOptions}
                title='فلتر نوع الطلب'
                placeholder='اختر نوع الطلب...'
                searchable={false}
                className='block w-full'
                buttonClassName='w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none'
                align='right'
              />
            </div>
            {/* =============== */}
            {/* =============== */}
            {/* =============== */}
            {/* =============== */}
            {/* =============== */}
            {/* =============== */}
            {/* =============== */}
            <div className='space-y-2 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800'>
              <span className='font-bold text-slate-200 block'>
                حالة الرحلة
              </span>
              <NiceSelect<string>
                value={statusFilter}
                onChange={(val) => setStatusFilter(val)}
                options={rideStatusOptions}
                title='فلتر حالة الرحلة'
                placeholder='اختر حالة الرحلة...'
                searchable={false}
                className='block w-full'
                buttonClassName='w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white outline-none'
                align='right'
              />
            </div>
            {/* ======================= */}
            {/* ======================= */}
            {/* ======================= */}
            {/* ======================= */}
            {/* ======================= */}
            {/* ======================= */}
            {/* ======================= */}
          </div>
        ) : null}
      </div>

      {/* حالة التحميل / الخطأ / الجدول */}
      {errorMsg ? (
        <div className='py-8 text-center text-xs font-bold text-rose-300'>
          {errorMsg}
        </div>
      ) : loading ? (
        <div className='py-10 text-center text-xs sm:text-sm text-slate-400'>
          جاري تحميل سجل الرحلات...
        </div>
      ) : paginatedRides.length === 0 ? (
        <div className='py-10 text-center space-y-2'>
          <p className='text-xs sm:text-sm text-slate-300 font-bold'>
            لا توجد رحلات مطابقة للبحث أو الفلاتر الحالية.
          </p>
          {activeFiltersCount > 0 ? (
            <button
              type='button'
              onClick={resetAllFilters}
              className='px-3.5 py-1.5 rounded-xl bg-blue-600/20 border border-blue-400/40 text-blue-200 text-xs font-bold cursor-pointer'
            >
              إعادة ضبط الفلاتر
            </button>
          ) : null}
        </div>
      ) : (
        <div className='max-h-[420px] overflow-auto rounded-xl border border-slate-800 bg-slate-900/40'>
          <table className='w-full text-xs text-right border-collapse min-w-[1060px]'>
            <thead className='sticky top-0 z-10 bg-slate-900/95 text-[11px] text-slate-300 border-b border-slate-700/80'>
              <tr>
                <th className='py-2.5 px-3 font-extrabold'>الكود والقرية</th>
                <th className='py-2.5 px-3 font-extrabold'>النوع والحالة</th>
                <th className='py-2.5 px-3 font-extrabold'>العميل والسائق</th>
                <th className='py-2.5 px-3 font-extrabold'>المسار والخريطة</th>
                <th className='py-2.5 px-3 font-extrabold'>
                  التفاصيل والمستفيد
                </th>
                <th className='py-2.5 px-3 font-extrabold'>السعر والمزايا</th>
                <th className='py-2.5 px-3 font-extrabold'>التوقيت</th>
              </tr>
            </thead>

            <tbody className='divide-y divide-slate-800/80'>
            {/* ==== */}
            {/* ==== */}
            {/* ==== */}
            {/* ==== */}
            {/* ==== */}
              {paginatedRides.map((ride) => {
                const typeMeta = getTypeMeta(ride.ride_type);
                const TypeIcon = typeMeta.Icon;
                const statusMeta = getStatusMeta(ride.status);
                const pickupParsed = parseAddressWithMap(ride.pickup_address);
                const dropoffParsed = parseAddressWithMap(ride.dropoff_address);
                const effectivePrice = Number(
                  ride.final_price_egp ?? ride.offered_price_egp ?? 0,
                );
// ===
// ===
// ===
const createdTiming = formatRideTiming(ride.created_at) ?? {
  dateLabel: '--',
  timeLabel: '--:--',
};
const scheduledTiming = formatRideTiming(ride.scheduled_for);
// ===
// ===
// ===
                const cust = extractCustomerInfo(ride.customer);
                const drv = extractDriverInfo(ride.driver);

                const custWa = formatEgyptWhatsAppUrl(cust.phone);
                const drvWa = formatEgyptWhatsAppUrl(drv.phone);

                const bName = (
                  ride.beneficiary_name ||
                  ride.for_other_name ||
                  ''
                ).trim();
                const bPhone = (
                  ride.beneficiary_phone ||
                  ride.for_other_phone ||
                  ''
                ).trim();
                const bKey = `${bName.toLowerCase()}|${bPhone}`;
                const bCount =
                  bName || bPhone
                    ? beneficiaryStats.find((x) => x.key === bKey)?.count || 1
                    : 0;

                return (
                  <tr
                    key={ride.id}
                    className='hover:bg-blue-950/25 transition align-top'
                  >
                    {/* 1. الكود والقرية */}
                    <td className='py-2.5 px-3 space-y-1'>
                      <div className='flex items-center gap-1.5'>
                        <Link
                          href={`/orders/${ride.id}`}
                          dir='ltr'
                          className='font-black text-blue-300 hover:text-emerald-300 transition'
                        >
                          {ride.tracking_code}
                        </Link>
                        <button
                          type='button'
                          onClick={() =>
                            void handleCopyCode(ride.tracking_code)
                          }
                          className='p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer'
                          title='نسخ الكود'
                        >
                          {copiedCode === ride.tracking_code ? (
                            <Check className='w-3 h-3 text-emerald-400' />
                          ) : (
                            <Copy className='w-3 h-3' />
                          )}
                        </button>
                      </div>
                      <div className='text-[11px] font-bold text-slate-300'>
                        {getVillageName(ride.villages)}
                      </div>
                      {ride.delivery_pin ? (
                        <div className='text-[10px] text-emerald-300/90'>
                          كود التسليم:{' '}
                          <span dir='ltr' className='font-black'>
                            {ride.delivery_pin}
                          </span>
                        </div>
                      ) : null}
                    </td>

                    {/* 2. النوع والحالة */}
                    <td className='py-2.5 px-3 space-y-1.5'>
                      <span
                        className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 ${typeMeta.badgeCls}`}
                      >
                        <TypeIcon className='w-3 h-3' />
                        <span>{typeMeta.label}</span>
                      </span>
                      <div>
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold inline-block ${statusMeta.cls}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                      {ride.cancel_reason || ride.driver_note ? (
                        <p className='text-[10px] text-rose-300/90 max-w-[160px] leading-snug'>
                          {ride.cancel_reason || ride.driver_note}
                        </p>
                      ) : null}
                    </td>

                    {/* 3. العميل والسائق مع أيقونات الاتصال والواتساب */}
                    <td className='py-2.5 px-3 space-y-2 min-w-[185px]'>
                      {/* العميل */}
                      <div className='rounded-lg  border border-slate-800 p-1.5 space-y-1'>
                        <div className='flex items-center justify-between gap-1'>
                          <span className='text-[10px] font-bold text-blue-300 truncate'>
                            عميل: {cust.name}
                          </span>
                          {cust.phone ? (
                            <div className='flex items-center gap-1 shrink-0'>
                              <a
                                href={`tel:${cust.phone}`}
                                title={`اتصال بالعميل (${cust.phone})`}
                                className='p-1 rounded-md bg-blue-600/20 hover:bg-blue-600/35 border border-blue-400/30 text-blue-200 transition'
                              >
                                <PhoneCall className='w-3 h-3' />
                              </a>
                              {custWa ? (
                                <a
                                  href={custWa}
                                  target='_blank'
                                  rel='noopener noreferrer'
                                  title={`واتساب العميل (${cust.phone})`}
                                  className='p-1 rounded-md bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-400/30 text-emerald-200 transition'
                                >
                                  <MessageCircle className='w-3 h-3' />
                                </a>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                        {cust.phone ? (
                          <div
                            dir='ltr'
                            className='text-[10px] text-slate-400 text-right'
                          >
                            {cust.phone}
                          </div>
                        ) : null}
                      </div>

                      {/* السائق */}
                      <div className='rounded-lg  border border-slate-800 p-1.5 space-y-1'>
                        {ride.driver_id ? (
                          <>
                            <div className='flex items-center justify-between gap-1'>
                              <span className='text-[10px] font-bold text-emerald-300 truncate'>
                                سائق: {drv.name}
                              </span>
                              {drv.phone ? (
                                <div className='flex items-center gap-1 shrink-0'>
                                  <a
                                    href={`tel:${drv.phone}`}
                                    title={`اتصال بالسائق (${drv.phone})`}
                                    className='p-1 rounded-md bg-blue-600/20 hover:bg-blue-600/35 border border-blue-400/30 text-blue-200 transition'
                                  >
                                    <PhoneCall className='w-3 h-3' />
                                  </a>
                                  {drvWa ? (
                                    <a
                                      href={drvWa}
                                      target='_blank'
                                      rel='noopener noreferrer'
                                      title={`واتساب السائق (${drv.phone})`}
                                      className='p-1 rounded-md bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-400/30 text-emerald-200 transition'
                                    >
                                      <MessageCircle className='w-3 h-3' />
                                    </a>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>
                            <div className='flex items-center justify-between gap-1 text-[10px] text-slate-400'>
                              {drv.phone ? (
                                <span dir='ltr'>{drv.phone}</span>
                              ) : (
                                <span />
                              )}
                              {drv.vehicle ? (
                                <span className='text-slate-300 truncate max-w-[95px]'>
                                  {drv.vehicle}
                                </span>
                              ) : null}
                            </div>
                          </>
                        ) : (
                          <span className='text-[10px] text-rose-300/90 font-semibold block'>
                            لم يُسند سائق بعد
                          </span>
                        )}
                      </div>
                    </td>

                    {/* 4. المسار والخريطة */}
                    <td className='py-2.5 px-3 space-y-1.5 max-w-[240px]'>
                      <div className='text-[11px] text-slate-100 leading-snug'>
                        <span className='text-emerald-400 font-bold'>من: </span>
                        <span>{pickupParsed.cleanText}</span>
                      </div>
                      <div className='text-[11px] text-slate-200 leading-snug'>
                        <span className='text-blue-400 font-bold'>إلى: </span>
                        <span>{dropoffParsed.cleanText}</span>
                      </div>
                      {pickupParsed.mapUrl ? (
                        <a
                          href={pickupParsed.mapUrl}
                          target='_blank'
                          rel='noopener noreferrer'
                          className='inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/35 border border-blue-400/35 text-blue-200 text-[10px] font-bold transition'
                        >
                          <MapPin className='w-3 h-3 text-emerald-300' />
                          <span>فتح الخريطة</span>
                          <ExternalLink className='w-3 h-3' />
                        </a>
                      ) : null}
                    </td>

                    {/* 5. التفاصيل والمستفيد */}
                    <td className='py-2.5 px-3 space-y-1.5 max-w-[220px]'>
                      {ride.home_order_details ? (
                        <div className='p-2 rounded-lg  border-slate-800 text-[11px] text-slate-200 whitespace-pre-line leading-relaxed'>
                          {ride.home_order_details}
                        </div>
                      ) : (
                        <span className='text-[10px] text-slate-500'>
                          لا توجد تفاصيل إضافية
                        </span>
                      )}

                      {bName || bPhone ? (
                        <div className='flex flex-wrap items-center gap-1'>
                          <span className='px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 text-[10px] font-bold inline-flex items-center gap-1'>
                            <ShieldCheck className='w-3 h-3 text-emerald-400' />
                            <span>{bName || 'مستفيد'}</span>
                            {bCount > 1 ? (
                              <span className='text-emerald-300 font-black'>
                                ({bCount}x)
                              </span>
                            ) : null}
                          </span>
                          {bPhone ? (
                            <span
                              dir='ltr'
                              className='text-[10px] text-slate-400'
                            >
                              {bPhone}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </td>

                    {/* 6. السعر والمزايا */}
                    <td className='py-2.5 px-3 space-y-1'>
                      <div className='text-xs sm:text-sm font-black text-emerald-300'>
                        {effectivePrice} جنيه
                      </div>
                      {ride.final_price_egp &&
                      ride.final_price_egp !== ride.offered_price_egp ? (
                        <div className='text-[10px] text-slate-400 line-through'>
                          مقترح: {ride.offered_price_egp} ج
                        </div>
                      ) : null}

                      {ride.round_trip_wait10 ? (
                        <div className='text-[10px] text-blue-300 font-bold inline-flex items-center gap-1'>
                          <Repeat className='w-3 h-3' />
                          <span>ذهاب وعودة ({ride.wait_minutes || 10} د)</span>
                        </div>
                      ) : null}

                      {ride.change_note &&
                      ride.change_note.trim() !== '' &&
                      ride.change_note !== 'none' ? (
                        <div className='text-[10px] text-slate-300 leading-snug'>
                          {ride.change_note}
                        </div>
                      ) : null}
                    </td>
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
                    {/* 7. التوقيت والحجز المسبق */}
                    <td className='py-2.5 px-3 whitespace-nowrap'>
                      <div className='flex flex-col items-start gap-1.5'>
                        {/* توقيت الإنشاء */}
                        <div className='inline-flex items-center gap-2 px-2.5 py-1 rounded-xl border text-[10px] sm:text-[11px] tabular-nums whitespace-nowrap bg-slate-900/95 border-white/15'>
                          <span className='inline-flex items-center gap-1 font-bold text-sky-300'>
                            <Calendar className='w-3 h-3 shrink-0 text-sky-400' />
                            <span>{createdTiming.dateLabel}</span>
                          </span>

                          <span
                            className='h-3 w-px bg-white/15'
                            aria-hidden='true'
                          />

                          <span
                            dir='ltr'
                            className='inline-flex items-center gap-1 font-extrabold text-emerald-300'
                          >
                            <Clock className='w-3 h-3 shrink-0 opacity-85' />
                            <span>{createdTiming.timeLabel}</span>
                          </span>
                        </div>

                        {/* الحجز المسبق */}
                        {scheduledTiming && (
                          <div className='inline-flex items-center gap-2 px-2.5 py-1 rounded-xl border text-[10px] sm:text-[11px] tabular-nums whitespace-nowrap bg-rose-950/35 border-rose-400/35 shadow-sm'>
                            <span className='inline-flex items-center gap-1 font-bold text-sky-300'>
                              <CalendarClock className='w-3 h-3 shrink-0 text-sky-400' />
                              <span>مسبق · {scheduledTiming.dateLabel}</span>
                            </span>

                            <span
                              className='h-3 w-px bg-white/15'
                              aria-hidden='true'
                            />

                            <span
                              dir='ltr'
                              className='inline-flex items-center gap-1 font-extrabold text-rose-200'
                            >
                              <Clock className='w-3 h-3 shrink-0 opacity-85' />
                              <span>{scheduledTiming.timeLabel}</span>
                            </span>
                          </div>
                        )}
                      </div>
                    </td>
                    {/* =============== */}
                    {/* =============== */}
                    {/* =============== */}
                    {/* =============== */}
                    {/* =============== */}
                    {/* =============== */}
                    {/* =============== */}
                    {/* =============== */}
                    {/* =============== */}
                  </tr>
                );
              })}

              {/* ==== */}
              {/* ==== */}
              {/* ==== */}
              {/* ==== */}
              {/* ==== */}
              {/* ==== */}
              {/* ==== */}
              {/* ==== */}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
