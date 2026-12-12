'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Search,
  Repeat,
  ArrowLeft,
  RefreshCw,
  User,
  Phone,
  ShieldCheck,
  Trash2,
  Eye,
  Truck,
  LayoutDashboard,
  AlertCircle,
  Sparkles,
  CheckCircle2,
  XCircle,
  Clock,
  EyeOff,
  Zap,
  Pencil,
  X,
  Check,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { TelegramConnectBanner } from '@/components/TelegramConnectBanner';
import { SITE_CONFIG } from '../config/site';

interface UserProfileInfo {
  id: string;
  full_name: string | null;
  phone: string | null;
  email?: string | null;
  role: string;
  is_banned?: boolean | null;
  ban_reason?: string | null;
  created_at?: string;
}

interface DriverSummaryInfo {
  id: string;
  vehicle_type: string;
  approval_status: string;
  subscription_active: boolean;
  rating_avg: number;
  completed_rides?: number | null;
}

interface HistoryRideRow {
  id: string;
  tracking_code: string;
  pickup_address: string;
  pickup_landmark?: string | null;
  dropoff_address: string;
  offered_price_egp: number;
  final_price_egp: number | null;
  wait_minutes?: number | null;
  change_note?: string | null;
  for_other_name?: string | null;
  for_other_phone?: string | null;
  status: string;
  created_at: string;
  roleTag?: 'customer' | 'driver';
}

type FilterBoxKey =
  | 'all'
  | 'active'
  | 'completed'
  | 'cancelled'
  | 'as_driver'
  | 'hidden';

const ACTIVE_RIDE_STATUSES = ['open', 'accepted', 'arrived', 'in_progress'];

function getHiddenStorageKey(userId: string) {
  return `wasalny_hidden_rides_${userId}`;
}

export default function ProfileAndRidesPage() {
  const router = useRouter();

  const [codeInput, setCodeInput] = useState('');
  const [listSearch, setListSearch] = useState('');
  // const [activeFilter, setActiveFilter] = useState<FilterBoxKey>('all');

  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfileInfo | null>(null);
  const [isEditingPhone, setIsEditingPhone] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [driverInfo, setDriverInfo] = useState<DriverSummaryInfo | null>(null);
  const [history, setHistory] = useState<HistoryRideRow[]>([]);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // =======================
  // =======================

  // =======================
  // =======================
  // =======================
  // =======================
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);

  const handleStartEditName = () => {
    setNameInput(profile?.full_name || '');
    setIsEditingName(true);
  };

  const handleSaveName = async () => {
    const trimmedName = nameInput.trim();
    if (!trimmedName || trimmedName === profile?.full_name) {
      setIsEditingName(false);
      return;
    }

    try {
      setSavingName(true);
      const supabase = createClient(); // <-- تأكد من استيرادها أو استخدم نفس المتغير الموجود في الملف
      const { error } = await supabase
        .from('profiles')
        .update({ full_name: trimmedName })

        .eq('id', profile.id);

      if (error) throw error;

      setProfile((prev: any) =>
        prev ? { ...prev, full_name: trimmedName } : prev,
      );
      setIsEditingName(false);
    } catch (err) {
      console.error('Error updating name:', err);
      alert('حصل خطأ أثناء تحديث الاسم، حاول مرة تانية.');
    } finally {
      setSavingName(false);
    }
  };
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================
  const EGYPT_MOBILE_REGEX = /^01[0125][0-9]{8}$/;

  function getPhoneValidationError(rawPhone: string): string | null {
    const phone = rawPhone.trim();

    if (!phone) {
      return 'أدخل رقم الهاتف أولاً.';
    }

    if (!EGYPT_MOBILE_REGEX.test(phone)) {
      return 'أدخل 11 رقماً صحيحاً يبدأ بـ 010 أو 011 أو 012 أو 015.';
    }

    // 1. منع تكرار نفس الرقم بالكامل (مثال: 01000000000 أو 01111111111)
    if (/^(\d)\1{10}$/.test(phone)) {
      return 'هذا الرقم غير حقيقي (أرقام مكررة بالكامل).';
    }

    // 2. منع تكرار نفس الرقم 6 مرات متتالية أو أكثر في أي جزء (مثال: 01011111122)
    if (/(\d)\1{5,}/.test(phone)) {
      return 'الرقم يبدو وهمياً بسبب تكرار أرقام متتالية بشكل غير طبيعي.';
    }

    // 3. منع الأرقام التسلسلية الصاعدة أو الهابطة الواضحة (مثال: 01234567890 أو 01012345678)
    const ascending = '01234567890123456789';
    const descending = '98765432109876543210';
    const lastEight = phone.slice(3);

    if (ascending.includes(lastEight) || descending.includes(lastEight)) {
      return 'الرقم يبدو وهمياً (تسلسل أرقام متتالي).';
    }

    // 4. منع الأنماط الثنائية المكررة البسيطة (مثال: 01010101010 أو 01212121212)
    if (/^(010|011|012|015)(\d\d)\2\2\2$/.test(phone)) {
      return 'الرقم يبدو وهمياً (نمط مكرر).';
    }

    // 5. منع الأصفار الكثيرة جداً بعد البادئة (مثال: 01000000123)
    const afterPrefix = phone.slice(3);
    const zeroCount = (afterPrefix.match(/0/g) || []).length;
    if (zeroCount >= 6) {
      return 'الرقم يحتوي على عدد أصفار غير طبيعي، تأكد من كتابته بشكل صحيح.';
    }

    return null;
  }
  // =======================
  // =======================
  // =======================
  // =======================
  // =======================

  function readLocalHidden(uid: string): string[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(getHiddenStorageKey(uid));
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  }

  function writeLocalHidden(uid: string, ids: string[]) {
    setHiddenIds(ids);
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        getHiddenStorageKey(uid),
        JSON.stringify(ids),
      );
    } catch {
      // تجاهل خطأ التخزين المحلي
    }
  }

  async function loadProfileAndHistory() {
    setLoading(true);
    setActionError(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setUserId(null);
        setProfile(null);
        setDriverInfo(null);
        setHistory([]);
        setLoading(false);
        return;
      }

      setUserId(user.id);
      const localHidden = readLocalHidden(user.id);
      setHiddenIds(localHidden);

      const { data: profRow } = await supabase
        .from('profiles')
        .select(
          'id, full_name, phone, email, role, is_banned, ban_reason, created_at',
        )
        .eq('id', user.id)
        .maybeSingle();

      // التحقق هل المستخدم مسجل كسائق في جدول drivers
      const { data: driverRow } = await supabase
        .from('drivers')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();

      const resolvedRole =
        user.email?.toLowerCase() === SITE_CONFIG.adminEmail.toLowerCase()
          ? 'admin'
          : driverRow
            ? 'driver'
            : profRow?.role || 'customer';

      setProfile(
        profRow
          ? ({ ...profRow, role: resolvedRole } as UserProfileInfo)
          : null,
      );

      const { data: drvRow } = await supabase
        .from('drivers')
        .select(
          'id, vehicle_type, approval_status, subscription_active, rating_avg, completed_rides',
        )
        .eq('user_id', user.id)
        .maybeSingle();

      const drvTyped = (drvRow as DriverSummaryInfo | null) || null;
      setDriverInfo(drvTyped);

      const { data: customerRides } = await supabase
        .from('rides')
        .select(
          'id, tracking_code, pickup_address, pickup_landmark, dropoff_address, offered_price_egp, final_price_egp, wait_minutes, change_note, for_other_name, for_other_phone, status, created_at',
        )
        .eq('customer_id', user.id)
        .order('created_at', { ascending: false })
        .limit(40);

      const combinedMap = new Map<string, HistoryRideRow>();
      for (const r of (customerRides as HistoryRideRow[]) || []) {
        combinedMap.set(r.id, { ...r, roleTag: 'customer' });
      }

      if (drvTyped?.id) {
        const { data: driverRides } = await supabase
          .from('rides')
          .select(
            'id, tracking_code, pickup_address, pickup_landmark, dropoff_address, offered_price_egp, final_price_egp, wait_minutes, change_note, for_other_name, for_other_phone, status, created_at',
          )
          .eq('driver_id', drvTyped.id)
          .order('created_at', { ascending: false })
          .limit(40);

        for (const dr of (driverRides as HistoryRideRow[]) || []) {
          if (!combinedMap.has(dr.id)) {
            combinedMap.set(dr.id, { ...dr, roleTag: 'driver' });
          }
        }
      }

      const sorted = Array.from(combinedMap.values()).sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );

      setHistory(sorted);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProfileAndHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSearchByCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSearchError(null);
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned) return;

    const supabase = createClient();
    const { data } = await supabase
      .from('rides')
      .select('id')
      .eq('tracking_code', cleaned)
      .maybeSingle();

    if (!data?.id) {
      setSearchError(
        'لم يتم العثور على طلب بهذا الكود. تأكد من كتابته مثل WN-123456.',
      );
      return;
    }

    router.push(`/orders/${data.id}`);
  }

  async function handleHideOrder(item: HistoryRideRow) {
    setActionError(null);
    setActionNotice(null);

    if (ACTIVE_RIDE_STATUSES.includes(item.status)) {
      setActionError(
        'لا يمكن إخفاء طلب ما زال جارياً أو مفتوحاً. افتح الطلب أولاً لإلغائه أو إتمامه ثم أخفه من السجل.',
      );
      return;
    }

    if (!userId) return;

    const nextHidden = Array.from(new Set([...hiddenIds, item.id]));
    writeLocalHidden(userId, nextHidden);
    setActionNotice(`تم إخفاء الطلب ${item.tracking_code} من سجلك الظاهر.`);

    try {
      const supabase = createClient();
      if (item.roleTag === 'customer') {
        await supabase
          .from('rides')
          .update({ is_hidden_by_customer: true })
          .eq('id', item.id)
          .eq('customer_id', userId);
      }
    } catch {
      // الإخفاء المحلي محفوظ
    }
  }

  function handleRestoreHiddenOrder(rideId: string) {
    if (!userId) return;
    const nextHidden = hiddenIds.filter((id) => id !== rideId);
    writeLocalHidden(userId, nextHidden);
    setActionNotice('تمت إعادة إظهار الطلب في سجلك.');
  }
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================

  type TimeRangeKey = 'all' | 'today' | 'week' | 'month';

  const isApprovedDriver = Boolean(
    driverInfo &&
    (driverInfo.approval_status === 'approved' || Boolean(driverInfo.id)),
  );

  const [profileRoleTab, setProfileRoleTab] = useState<'driver' | 'customer'>(
    isApprovedDriver ? 'driver' : 'customer',
  );
  const [customerFilter, setCustomerFilter] = useState<string>('all');
  const [driverFilter, setDriverFilter] = useState<string>('all');
  const [timeRange, setTimeRange] = useState<TimeRangeKey>('all');

  const effectiveRoleTab: 'driver' | 'customer' = isApprovedDriver
    ? profileRoleTab
    : 'customer';

  const activeFilter =
    effectiveRoleTab === 'driver' ? driverFilter : customerFilter;

  const setActiveFilter = (key: string) => {
    if (effectiveRoleTab === 'driver') {
      setDriverFilter(key);
    } else {
      setCustomerFilter(key);
    }
  };

  // 1) رحلات العميل والسواق من history
  const customerRides = useMemo(() => {
    return (history || []).filter((item) => item.roleTag !== 'driver');
  }, [history]);

  const driverRides = useMemo(() => {
    if (!isApprovedDriver) return [];
    return (history || []).filter((item) => item.roleTag === 'driver');
  }, [history, isApprovedDriver]);

  // 2) فلترة حسب الوقت بدون Date.now() مباشرة أثناء render
  const [referenceNow] = useState(() => Date.now());

  const isWithinTimeRange = useCallback(
    (item: any, range: TimeRangeKey) => {
      if (range === 'all') return true;
      const rawDate = item.completed_at || item.created_at;
      if (!rawDate) return false;

      const itemTime = new Date(rawDate).getTime();
      if (Number.isNaN(itemTime)) return false;

      if (range === 'today') {
        const startOfToday = new Date(referenceNow);
        startOfToday.setHours(0, 0, 0, 0);
        return itemTime >= startOfToday.getTime();
      }
      if (range === 'week') {
        return itemTime >= referenceNow - 7 * 24 * 60 * 60 * 1000;
      }
      if (range === 'month') {
        return itemTime >= referenceNow - 30 * 24 * 60 * 60 * 1000;
      }
      return true;
    },
    [referenceNow],
  );

  const timeScopedCustomerRides = useMemo(() => {
    return customerRides.filter((item) => isWithinTimeRange(item, timeRange));
  }, [customerRides, isWithinTimeRange, timeRange]);

  const timeScopedDriverRides = useMemo(() => {
    return driverRides.filter((item) => isWithinTimeRange(item, timeRange));
  }, [driverRides, isWithinTimeRange, timeRange]);

  // 3) حساب المصروفات والدخل من الرحلات المكتملة
  const sumCompletedPrices = useCallback(
    (items: any[]) =>
      items
        .filter(
          (item) => !hiddenIds.includes(item.id) && item.status === 'completed',
        )
        .reduce(
          (sum, item) =>
            sum + Number(item.final_price_egp ?? item.offered_price_egp ?? 0),
          0,
        ),
    [hiddenIds],
  );

  const customerSpentAmount = useMemo(() => {
    return sumCompletedPrices(timeScopedCustomerRides);
  }, [timeScopedCustomerRides, sumCompletedPrices]);

  const driverCompletedEarnings = useMemo(() => {
    return sumCompletedPrices(timeScopedDriverRides);
  }, [timeScopedDriverRides, sumCompletedPrices]);

  // 4) بوكسات الفلاتر
  const customerFilterBoxes = useMemo(() => {
    const visibleCustomer = timeScopedCustomerRides.filter(
      (r) => !hiddenIds.includes(r.id),
    );
    const hiddenCustomerCount = timeScopedCustomerRides.filter((r) =>
      hiddenIds.includes(r.id),
    ).length;

    return [
      {
        key: 'all',
        label: 'كل طلباتي',
        count: visibleCustomer.length,
        accentClass: 'border-blue-400/40 bg-blue-950/30 text-blue-200',
      },
      {
        key: 'active',
        label: 'جارية / مفتوحة',
        count: visibleCustomer.filter(
          (r) => ACTIVE_RIDE_STATUSES.includes(r.status) || r.status === 'open',
        ).length,
        accentClass: 'border-amber-400/40 bg-amber-950/30 text-amber-200',
      },
      {
        key: 'completed',
        label: 'مكتملة',
        count: visibleCustomer.filter((r) => r.status === 'completed').length,
        accentClass: 'border-emerald-400/40 bg-emerald-950/30 text-emerald-200',
      },
      {
        key: 'cancelled',
        label: 'ملغاة',
        count: visibleCustomer.filter((r) => r.status === 'cancelled').length,
        accentClass: 'border-rose-400/40 bg-rose-950/30 text-rose-200',
      },
      {
        key: 'expired',
        label: 'منتهية',
        count: visibleCustomer.filter((r) => r.status === 'expired').length,
        accentClass: 'border-slate-500/40 bg-slate-900/70 text-slate-300',
      },
      {
        key: 'spent',
        label: 'مصروفات المواصلات',
        count: `${customerSpentAmount.toLocaleString('ar-EG')} ج.م`,
        accentClass: 'border-purple-400/40 bg-purple-950/30 text-purple-200',
      },
    ];
  }, [timeScopedCustomerRides, hiddenIds, customerSpentAmount]);

  const driverFilterBoxes = useMemo(() => {
    const visibleDriver = timeScopedDriverRides.filter(
      (r) => !hiddenIds.includes(r.id),
    );

    return [
      {
        key: 'all',
        label: 'كل مشاوير الشغل',
        count: visibleDriver.length,
        accentClass: 'border-cyan-400/40 bg-cyan-950/30 text-cyan-200',
      },
      {
        key: 'active',
        label: 'جارية / مفتوحة',
        count: visibleDriver.filter(
          (r) => ACTIVE_RIDE_STATUSES.includes(r.status) || r.status === 'open',
        ).length,
        accentClass: 'border-amber-400/40 bg-amber-950/30 text-amber-200',
      },
      {
        key: 'completed',
        label: 'رحلات مكتملة',
        count: visibleDriver.filter((r) => r.status === 'completed').length,
        accentClass: 'border-emerald-400/40 bg-emerald-950/30 text-emerald-200',
      },
      {
        key: 'cancelled',
        label: 'ملغاة',
        count: visibleDriver.filter((r) => r.status === 'cancelled').length,
        accentClass: 'border-rose-400/40 bg-rose-950/30 text-rose-200',
      },
      {
        key: 'expired',
        label: 'منتهية',
        count: visibleDriver.filter((r) => r.status === 'expired').length,
        accentClass: 'border-slate-500/40 bg-slate-900/70 text-slate-300',
      },
      {
        key: 'earnings',
        label: 'دخل المكتمل',
        count: `${driverCompletedEarnings.toLocaleString('ar-EG')} ج.م`,
        accentClass: 'border-purple-400/40 bg-purple-950/30 text-purple-200',
      },
    ];
  }, [timeScopedDriverRides, driverCompletedEarnings]);

  const filterBoxes =
    effectiveRoleTab === 'driver' ? driverFilterBoxes : customerFilterBoxes;

  // 5) القائمة النهائية المفلترة
  const filteredRides = useMemo(() => {
    const q = (listSearch || '').trim().toLowerCase();
    const sourceList =
      effectiveRoleTab === 'driver'
        ? timeScopedDriverRides
        : timeScopedCustomerRides;

    return sourceList.filter((item) => {
      const isHidden = hiddenIds.includes(item.id);

      if (effectiveRoleTab === 'customer' && activeFilter === 'hidden') {
        if (!isHidden) return false;
      } else {
        if (isHidden) return false;
        if (activeFilter === 'earnings' || activeFilter === 'spent') {
          if (item.status !== 'completed') return false;
        } else if (activeFilter === 'active') {
          if (
            !ACTIVE_RIDE_STATUSES.includes(item.status) &&
            item.status !== 'open'
          ) {
            return false;
          }
        } else if (activeFilter !== 'all') {
          if (item.status !== activeFilter) return false;
        }
      }

      if (!q) return true;
      return (
        (item.tracking_code || '').toLowerCase().includes(q) ||
        (item.pickup_address || '').toLowerCase().includes(q) ||
        (item.dropoff_address || '').toLowerCase().includes(q) ||
        (item.status || '').toLowerCase().includes(q)
      );
    });
  }, [
    effectiveRoleTab,
    timeScopedDriverRides,
    timeScopedCustomerRides,
    hiddenIds,
    activeFilter,
    listSearch,
  ]);

  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================

  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  const handleSavePhone = async () => {
    const cleaned = phoneInput.replace(/\D/g, '').trim();
    const phoneError = getPhoneValidationError(cleaned);

    if (phoneError) {
      setActionError(phoneError);
      return;
    }

    try {
      setSavingPhone(true);
      setActionError(null);

      const supabase = createClient();
      const { data: authData, error: authErr } = await supabase.auth.getUser();
      const currentUserId = authData?.user?.id;

      if (authErr || !currentUserId) {
        setActionError('انتهت جلسة الدخول؛ يرجى تسجيل الدخول مرة أخرى.');
        return;
      }

      const targetId = profile?.id || userId || currentUserId;
      if (targetId !== currentUserId) {
        setActionError('غير مصرح لك بتعديل بيانات هذا الحساب.');
        return;
      }

      if (profile?.phone === cleaned) {
        setIsEditingPhone(false);
        return;
      }

      const updatedAt = new Date().toISOString();
      const { error } = await supabase
        .from('profiles')
        .update({
          phone: cleaned,
          updated_at: updatedAt,
        })
        .eq('id', currentUserId);

      if (error) throw error;

      setProfile((prev) =>
        prev ? { ...prev, phone: cleaned, updated_at: updatedAt } : prev,
      );
      setIsEditingPhone(false);
      setActionNotice('تم حفظ رقم الهاتف بنجاح.');
    } catch (err) {
      console.error('Error saving phone:', err);
      setActionError('تعذّر حفظ رقم الهاتف حالياً، حاول مرة أخرى.');
    } finally {
      setSavingPhone(false);
    }
  };
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================

  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  // ==========================================
  const PAGE_SIZE = 5;
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [listSearch, filteredRides.length]);
  // ==========================================
  // ==========================================
  // ==========================================
  return (
    <div className='max-w-4xl mx-auto space-y-6'>
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* هيرو البروفايل الكامل من الزيرو للهيرو */}
      <section className='rounded-3xl glass-panel p-6 sm:p-7 border border-slate-400/20 bg-gradient-to-br from-slate-950/95 via-slate-900/85 to-blue-950/35 space-y-5'>
        <div className='flex flex-wrap items-start justify-between gap-4'>
          <div className='flex items-center gap-4'>
            <div className='w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-emerald-600 flex items-center justify-center shadow-lg shrink-0'>
              <User className='w-7 h-7 text-white' />
            </div>
            <div className='space-y-1'>
              <div className='flex flex-wrap items-center gap-2'>
                {isEditingName ? (
                  <div className='flex flex-wrap items-center gap-2'>
                    <input
                      type='text'
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveName();
                        if (e.key === 'Escape') setIsEditingName(false);
                      }}
                      placeholder='اكتب الاسم الجديد...'
                      autoFocus
                      disabled={savingName}
                      className='px-3 py-1.5 rounded-xl bg-slate-900 border border-emerald-500/50 text-white text-base sm:text-lg font-bold outline-none focus:border-emerald-400'
                    />
                    <button
                      type='button'
                      onClick={handleSaveName}
                      disabled={savingName || !nameInput.trim()}
                      title='حفظ الاسم'
                      className='p-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white cursor-pointer transition'
                    >
                      <Check className='w-4 h-4' />
                    </button>
                    <button
                      type='button'
                      onClick={() => setIsEditingName(false)}
                      disabled={savingName}
                      title='إلغاء'
                      className='p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer transition'
                    >
                      <X className='w-4 h-4' />
                    </button>
                  </div>
                ) : (
                  <div className='flex items-center gap-2'>
                    <h1 className='text-xl sm:text-2xl font-extrabold text-white'>
                      {profile?.full_name || 'بروفايل المستخدم'}
                    </h1>
                    <button
                      type='button'
                      onClick={handleStartEditName}
                      title='تعديل الاسم'
                      className='p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white cursor-pointer transition'
                    >
                      <Pencil className='w-4 h-4' />
                    </button>
                  </div>
                )}

                {profile?.role ? (
                  <span className='px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-blue-500/20 text-blue-200 border border-blue-400/35'>
                    {profile.role === 'admin'
                      ? 'مدير النظام'
                      : profile.role === 'driver'
                        ? 'سائق'
                        : 'عميل'}
                  </span>
                ) : null}

                {profile ? (
                  profile.is_banned ? (
                    <span className='px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/20 text-rose-200 border border-rose-400/35'>
                      حساب موقوف
                    </span>
                  ) : (
                    <span className='px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'>
                      حساب نشط
                    </span>
                  )
                ) : null}
              </div>

              <p className='text-xs sm:text-sm text-slate-300'>
                {userId
                  ? 'ملفك الشخصي الكامل، إحصائيات رحلاتك، فلاتر السجل، والتتبع السريع'
                  : 'سجّل دخولك لعرض بيانات بروفايلك وسجل رحلاتك بالكامل'}
              </p>
            </div>
          </div>

          <div className='flex flex-wrap items-center gap-2'>
            {userId && !profile?.is_banned ? (
              <Link
                href='/order/new'
                className='px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition'
              >
                <Zap className='w-3.5 h-3.5' />
                <span>طلب جديد</span>
              </Link>
            ) : null}

            {profile?.role === 'admin' ? (
              <Link
                href='/admin'
                className='px-4 py-2 rounded-xl bg-rose-600/25 hover:bg-rose-600/40 border border-rose-400/35 text-rose-200 text-xs font-extrabold inline-flex items-center gap-1.5 transition'
              >
                <LayoutDashboard className='w-3.5 h-3.5' />
                <span>لوحة الأدمن</span>
              </Link>
            ) : null}

            {!userId ? (
              <Link
                href='/auth/login?next=/track'
                className='px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold transition'
              >
                تسجيل الدخول
              </Link>
            ) : null}
          </div>
        </div>

        {/* بيانات الهوية والتواصل */}
        {userId ? (
          <div className='grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-400/15 text-xs'>
            <div className='p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/90 flex items-center gap-2.5'>
              <Phone className='w-4 h-4 text-blue-400 shrink-0' />
              <div className='min-w-0 flex-1'>
                <span className='text-slate-400 block text-[11px] mb-1'>
                  رقم الهاتف
                </span>

                {!isEditingPhone ? (
                  <div className='flex items-center gap-2.5'>
                    <span dir='ltr' className='font-extrabold text-white'>
                      {profile?.phone || 'غير مسجل'}
                    </span>
                    {!profile?.is_banned ? (
                      <button
                        type='button'
                        onClick={() => {
                          setPhoneInput(profile?.phone || '');
                          setIsEditingPhone(true);
                        }}
                        className='px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 text-[11px] font-bold cursor-pointer transition'
                      >
                        {profile?.phone ? 'تعديل' : '+ إضافة رقم'}
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <div className='space-y-1.5 mt-1'>
                    <div className='flex flex-wrap items-center gap-2'>
                      <input
                        type='tel'
                        inputMode='numeric'
                        dir='ltr'
                        maxLength={11}
                        placeholder='010xxxxxxxx'
                        value={phoneInput}
                        onChange={(e) =>
                          setPhoneInput(
                            e.target.value.replace(/\D/g, '').slice(0, 11),
                          )
                        }
                        className='px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-sm font-bold focus:outline-none focus:border-emerald-500 w-36'
                      />
                      <button
                        type='button'
                        disabled={
                          savingPhone ||
                          Boolean(getPhoneValidationError(phoneInput))
                        }
                        onClick={handleSavePhone}
                        className='px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer transition'
                      >
                        {savingPhone ? 'جاري الحفظ...' : 'حفظ'}
                      </button>
                      <button
                        type='button'
                        disabled={savingPhone}
                        onClick={() => setIsEditingPhone(false)}
                        className='px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer transition'
                      >
                        إلغاء
                      </button>
                    </div>

                    {phoneInput.length > 0 &&
                    getPhoneValidationError(phoneInput) ? (
                      <p className='text-[11px] text-rose-300'>
                        {getPhoneValidationError(phoneInput)}
                      </p>
                    ) : null}
                  </div>
                )}
              </div>
            </div>

            <div className='p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/90 flex items-center gap-2.5'>
              <ShieldCheck className='w-4 h-4 text-emerald-400 shrink-0' />
              <div className='min-w-0'>
                <span className='text-slate-400 block text-[11px]'>
                  البريد الإلكتروني
                </span>
                <span className='font-bold text-slate-200 truncate block'>
                  {profile?.email || 'مرتبط بالحساب'}
                </span>
              </div>
            </div>

            <div className='p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/90 flex items-center gap-2.5'>
              <Clock className='w-4 h-4 text-blue-400 shrink-0' />
              <div>
                <span className='text-slate-400 block text-[11px]'>
                  تاريخ الانضمام
                </span>
                <span className='font-bold text-slate-200'>
                  {profile?.created_at
                    ? new Date(profile.created_at).toLocaleDateString('ar-EG', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })
                    : 'حساب مفعل'}
                </span>
              </div>
            </div>
          </div>
        ) : null}

        {/* تنبيه وربط تليجرام الخاص بالعميل */}
        {userId && !profile?.is_banned ? (
          <TelegramConnectBanner userId={userId} />
        ) : null}

        {profile?.is_banned ? (
          <div className='p-3.5 rounded-2xl bg-rose-950/50 border border-rose-500/45 text-xs text-rose-200 flex items-center gap-2'>
            <AlertCircle className='w-4 h-4 text-rose-400 shrink-0' />
            <span>
              الحساب محظور حالياً
              {profile.ban_reason ? `: ${profile.ban_reason}` : '.'}
            </span>
          </div>
        ) : null}

        {driverInfo ? (
          <div className='p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-3 text-xs'>
            <div className='flex items-center gap-2.5 text-emerald-200'>
              <Truck className='w-4 h-4 text-emerald-400 shrink-0' />
              <span>
                ملف السائق: <strong>{driverInfo.vehicle_type}</strong> •
                الاعتماد:{' '}
                <strong>
                  {driverInfo.approval_status === 'approved'
                    ? 'معتمد'
                    : driverInfo.approval_status === 'pending'
                      ? 'قيد المراجعة'
                      : driverInfo.approval_status === 'rejected'
                        ? 'مرفوض'
                        : driverInfo.approval_status}
                </strong>{' '}
                • التقييم:{' '}
                <strong>
                  {Number(driverInfo.rating_avg || 5).toFixed(1)} ★
                </strong>
              </span>
            </div>
            <Link
              href='/driver'
              className='px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition'
            >
              فتح بوابة السائق
            </Link>
          </div>
        ) : null}
      </section>
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* بوكسات الفلاتر التفاعلية المفصولة حسب الدور والوقت */}
      <section className='space-y-3'>
        <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-2.5'>
          <div className='flex flex-wrap items-center gap-2.5'>
            <h2 className='text-sm sm:text-base font-extrabold text-white'>
              {effectiveRoleTab === 'driver'
                ? 'تحليلات ومشاوير السواق'
                : 'تصنيف طلباتي كعميل'}
            </h2>

            {isApprovedDriver && (
              <div className='inline-flex rounded-xl bg-slate-900/90 p-1 border border-slate-800'>
                <button
                  type='button'
                  onClick={() => setProfileRoleTab('driver')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    profileRoleTab === 'driver'
                      ? 'bg-white text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  شغل السواق ({timeScopedDriverRides.length})
                </button>
                <button
                  type='button'
                  onClick={() => setProfileRoleTab('customer')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    profileRoleTab === 'customer'
                      ? 'bg-white text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  طلباتي كعميل ({timeScopedCustomerRides.length})
                </button>
              </div>
            )}
          </div>

          <button
            type='button'
            onClick={loadProfileAndHistory}
            className='self-start sm:self-auto px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer'
          >
            <RefreshCw className='w-3.5 h-3.5' />
            <span>تحديث السجل</span>
          </button>
        </div>

        {/* فلتر الفترة الزمنية للتحليلات والبوكسات */}
        <div className='flex items-center gap-1.5 overflow-x-auto pb-1'>
          {[
            { key: 'all', label: 'كل الوقت' },
            { key: 'today', label: 'اليوم' },
            { key: 'week', label: 'الأسبوع' },
            { key: 'month', label: 'الشهر' },
          ].map((period) => {
            const isActivePeriod = timeRange === period.key;
            return (
              <button
                key={period.key}
                type='button'
                onClick={() => setTimeRange(period.key as TimeRangeKey)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition whitespace-nowrap cursor-pointer ${
                  isActivePeriod
                    ? 'bg-blue-500/20 border-blue-400/50 text-blue-200'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                {period.label}
              </button>
            );
          })}
        </div>

        <div className='grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5'>
          {filterBoxes.map((box) => {
            const isSelected = activeFilter === box.key;
            return (
              <button
                key={box.key}
                type='button'
                onClick={() => setActiveFilter(box.key)}
                className={`p-3 rounded-2xl border text-right transition cursor-pointer ${
                  isSelected
                    ? `${box.accentClass} ring-2 ring-white/40 scale-[1.01]`
                    : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <span className='text-lg font-black block'>{box.count}</span>
                <span className='text-xs font-bold block mt-0.5'>
                  {box.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}

      {/* البحث السريع برقم التتبع المباشر */}
      <form
        onSubmit={handleSearchByCode}
        className='rounded-3xl glass-panel p-5 sm:p-6 space-y-3'
      >
        <h2 className='text-base sm:text-lg font-extrabold text-white'>
          تتبع طلب فوري بكود التتبع
        </h2>
        <p className='text-xs text-slate-300'>
          أدخل كود الرحلة مثل <span dir='ltr'>WN-123456</span> للانتقال المباشر
          لصفحة المتابعة.
        </p>

        <div className='flex flex-col sm:flex-row gap-2.5'>
          <div className='relative flex-1'>
            <Search className='w-4 h-4 text-slate-400 absolute right-3.5 top-3' />
            <input
              type='text'
              dir='ltr'
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder='WN-123456'
              className='w-full pr-10 pl-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-700 text-white text-sm text-right outline-none'
            />
          </div>
          <button
            type='submit'
            className='px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm cursor-pointer'
          >
            فتح الرحلة
          </button>
        </div>

        {searchError ? (
          <p className='text-xs text-rose-300'>{searchError}</p>
        ) : null}
      </form>
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}

      {/* قائمة الرحلات مع بحث، باجينيشن علوي (3 أرقام + سحب أفقي)، وسكرول داخلي متوسط */}
      {(() => {
        const PAGE_SIZE = 5;
        const VISIBLE_PAGE_NUMBERS = 3;
        const totalItems = filteredRides.length;
        const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
        const activePage = Math.min(Math.max(1, currentPage), totalPages);
        const startIndex = (activePage - 1) * PAGE_SIZE;
        const endIndex = Math.min(startIndex + PAGE_SIZE, totalItems);
        const paginatedRides = filteredRides.slice(
          startIndex,
          startIndex + PAGE_SIZE,
        );

        const halfWindow = Math.floor(VISIBLE_PAGE_NUMBERS / 2);
        let windowStart = Math.max(1, activePage - halfWindow);
        let windowEnd = Math.min(
          totalPages,
          windowStart + VISIBLE_PAGE_NUMBERS - 1,
        );
        windowStart = Math.max(1, windowEnd - VISIBLE_PAGE_NUMBERS + 1);

        const pageNumbers = Array.from(
          { length: windowEnd - windowStart + 1 },
          (_, idx) => windowStart + idx,
        );

        return (
          <section className='rounded-3xl glass-panel p-5 sm:p-6 border border-emerald-400/20 bg-gradient-to-b from-slate-950/90 via-slate-950/80 to-slate-900/85 shadow-2xl shadow-cyan-950/20 space-y-4'>
            {/* الهيدر العلوي: العنوان + Showing + الباجينيشن + البحث */}
            <div className='flex flex-col gap-3 pb-3.5 border-b border-slate-800/80'>
              <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-3'>
                <div className='flex flex-wrap items-center gap-2.5'>
                  <h2 className='text-base sm:text-lg font-extrabold text-white flex items-center gap-2'>
                    <span className='w-2.5 h-2.5 rounded-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-fuchsia-400 inline-block' />
                    <span>سجل الرحلات ({totalItems})</span>
                  </h2>

                  {!loading && totalItems > 0 ? (
                    <span className='inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-emerald-500/15 via-cyan-500/15 to-fuchsia-500/15 border border-cyan-400/30 text-[11px] font-bold text-cyan-200 tabular-nums'>
                      <span className='relative flex h-2 w-2 shrink-0'>
                        <span
                          aria-hidden='true'
                          className='animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75'
                        />
                        <span className='relative inline-flex rounded-full h-2 w-2 bg-emerald-400' />
                      </span>
                      <span>
                        Showing {startIndex + 1}–{endIndex} of {totalItems}
                      </span>
                    </span>
                  ) : null}
                </div>

                <div className='relative w-full sm:w-64'>
                  <Search className='w-3.5 h-3.5 text-cyan-300/80 absolute right-3 top-2.5' />
                  <input
                    type='text'
                    value={listSearch}
                    onChange={(e) => setListSearch(e.target.value)}
                    placeholder='ابحث بالكود أو العنوان...'
                    className='w-full pr-8 pl-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700/90 focus:border-emerald-400 text-xs text-white outline-none transition'
                  />
                </div>
              </div>

              {/* شريط التنقل العلوي: السابق + 3 أرقام بسحب أفقي + التالي */}
              {!loading && totalPages > 1 ? (
                <div className='flex flex-wrap items-center justify-between gap-2 pt-1 text-xs'>
                  <span className='text-[11px] text-slate-400 font-semibold tabular-nums'>
                    Page {activePage} of {totalPages}
                  </span>

                  <div className='flex items-center gap-1.5 max-w-full'>
                    <button
                      type='button'
                      disabled={activePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className='px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700/90 text-[11px] font-bold text-slate-200 shrink-0 cursor-pointer transition'
                    >
                      السابق
                    </button>

                    {/* حاوية أرقام الصفحات (حد أقصى 3 أرقام ظاهرة + سكرول أفقي نحيف) */}
                    <div
                      dir='ltr'
                      className='flex items-center gap-1 max-w-[116px] overflow-x-auto pb-1 [scrollbar-width:thin] [scrollbar-color:#22d3ee_transparent] [&::-webkit-scrollbar]:h-1 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-slate-900/70 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gradient-to-r [&::-webkit-scrollbar-thumb]:from-emerald-400 [&::-webkit-scrollbar-thumb]:via-cyan-400 [&::-webkit-scrollbar-thumb]:to-fuchsia-500'
                    >
                      {pageNumbers.map((pageNum) => {
                        const isCurrent = pageNum === activePage;
                        return (
                          <button
                            key={pageNum}
                            type='button'
                            onClick={() => setCurrentPage(pageNum)}
                            className={
                              isCurrent
                                ? 'min-w-[28px] h-7 px-2 rounded-lg bg-gradient-to-r from-emerald-400 via-cyan-400 to-fuchsia-400 text-slate-950 font-extrabold text-[11px] shadow-sm shadow-cyan-400/25 shrink-0 cursor-pointer transition tabular-nums'
                                : 'min-w-[28px] h-7 px-2 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-200 font-bold text-[11px] shrink-0 cursor-pointer transition tabular-nums'
                            }
                          >
                            {pageNum}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type='button'
                      disabled={activePage >= totalPages}
                      onClick={() =>
                        setCurrentPage((p) => Math.min(totalPages, p + 1))
                      }
                      className='px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700/90 text-[11px] font-bold text-slate-200 shrink-0 cursor-pointer transition'
                    >
                      التالي
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {actionNotice ? (
              <p className='text-xs text-emerald-200 bg-emerald-950/45 border border-emerald-400/30 rounded-xl p-3 flex items-center gap-2'>
                <CheckCircle2 className='w-4 h-4 text-emerald-400 shrink-0' />
                <span>{actionNotice}</span>
              </p>
            ) : null}

            {actionError ? (
              <p className='text-xs text-rose-200 bg-rose-950/45 border border-rose-400/30 rounded-xl p-3 flex items-center gap-2'>
                <XCircle className='w-4 h-4 text-rose-400 shrink-0' />
                <span>{actionError}</span>
              </p>
            ) : null}

            {loading ? (
              <p className='text-xs text-slate-300 text-center py-6'>
                جاري تحميل البروفايل والرحلات...
              </p>
            ) : totalItems === 0 ? (
              <p className='text-xs text-slate-400 text-center py-6'>
                لا توجد رحلات مطابقة للفلتر أو البحث الحالي.
              </p>
            ) : (
              /* سكرول داخلي متوسط الارتفاع مع شريط تمرير أصغر وألوان متدرجة */
              <div className='max-h-[450px] overflow-y-auto pl-1.5 pr-1 space-y-3 rounded-2xl [scrollbar-width:thin] [scrollbar-color:#22d3ee_#0f172a] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-slate-900/80 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gradient-to-b [&::-webkit-scrollbar-thumb]:from-emerald-400 [&::-webkit-scrollbar-thumb]:via-cyan-400 [&::-webkit-scrollbar-thumb]:to-fuchsia-500'>
                {paginatedRides.map((item) => {
                  const isActive = ACTIVE_RIDE_STATUSES.includes(item.status);
                  const isHidden = hiddenIds.includes(item.id);

                  const rawPickup = String(item.pickup_address || '');
                  const urlMatch = rawPickup.match(/https?:\/\/\S+/i);
                  const mapHref = urlMatch ? urlMatch[0] : null;
                  const cleanPickupTitle =
                    rawPickup
                      .replace(/https?:\/\/\S+/gi, '')
                      .replace(/📍/g, '')
                      .replace(/\|/g, ' ')
                      .replace(/\s+/g, ' ')
                      .trim() || 'نقطة البداية';

                  const statusLabelMap: Record<string, string> = {
                    open: 'مفتوحة',
                    accepted: 'مقبولة',
                    arrived: 'وصل السائق',
                    in_progress: 'جارية',
                    completed: 'مكتملة',
                    cancelled: 'ملغاة',
                    expired: 'منتهية',
                  };

                  const statusText =
                    statusLabelMap[String(item.status || '').toLowerCase()] ||
                    item.status;

                  const beneficiaryName = String(
                    (item as unknown as Record<string, unknown>)
                      ?.for_other_name ||
                      (item as unknown as Record<string, unknown>)
                        ?.beneficiary_name ||
                      '',
                  ).trim();

                  return (
                    <div
                      key={item.id}
                      className='p-4 rounded-2xl bg-slate-900/85 border border-slate-800/90 hover:border-cyan-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 transition'
                    >
                      <div className='space-y-1.5'>
                        <div className='flex flex-wrap items-center gap-2'>
                          <span
                            dir='ltr'
                            className='text-xs font-extrabold text-cyan-200 bg-gradient-to-r from-cyan-500/15 to-blue-500/15 border border-cyan-400/30 px-2.5 py-0.5 rounded-md'
                          >
                            {item.tracking_code}
                          </span>

                          <span className='px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200'>
                            {statusText}
                          </span>

                          {item.roleTag === 'driver' ? (
                            <span className='px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-200 text-[10px] font-bold'>
                              كـ سائق
                            </span>
                          ) : null}

                          {beneficiaryName ? (
                            <span className='px-2 py-0.5 rounded-full bg-fuchsia-500/15 border border-fuchsia-400/25 text-fuchsia-200 text-[10px] font-bold'>
                              نيابة عن: {beneficiaryName}
                            </span>
                          ) : null}

                          {isHidden ? (
                            <span className='px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 text-[10px] font-bold inline-flex items-center gap-1'>
                              <EyeOff className='w-3 h-3' /> مخفي
                            </span>
                          ) : null}
                        </div>

                        <p className='text-sm font-bold text-white leading-relaxed'>
                          من {cleanPickupTitle} إلى {item.dropoff_address}
                        </p>

                        {mapHref ? (
                          <div>
                            <a
                              href={mapHref}
                              target='_blank'
                              rel='noopener noreferrer'
                              className='inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 hover:text-emerald-200 underline underline-offset-4 transition'
                            >
                              <span>افتح الخريطة عشان تشوف الموقع</span>
                            </a>
                          </div>
                        ) : null}

                        <p className='text-xs text-slate-400 tabular-nums'>
                          <strong className='text-emerald-300'>
                            {item.final_price_egp || item.offered_price_egp} ج
                          </strong>{' '}
                          •{' '}
                          {new Date(item.created_at).toLocaleString('ar-EG', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                            hour12: true,
                          })}
                          {(item.wait_minutes || 0) > 0
                            ? ` • انتظار ${item.wait_minutes} د`
                            : ''}
                        </p>
                      </div>

                      <div className='flex flex-wrap items-center gap-2 shrink-0'>
                        <Link
                          href={`/order/new?repeat=${item.id}`}
                          className='px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white inline-flex items-center gap-1 transition'
                        >
                          <Repeat className='w-3.5 h-3.5 text-emerald-300' />
                          <span>إعادة</span>
                        </Link>

                        <Link
                          href={`/orders/${item.id}`}
                          className='px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-xs font-bold text-white inline-flex items-center gap-1 shadow-md shadow-cyan-950/40 transition'
                        >
                          <span>فتح</span>
                          <ArrowLeft className='w-3.5 h-3.5' />
                        </Link>

                        {isHidden ? (
                          <button
                            type='button'
                            onClick={() => handleRestoreHiddenOrder(item.id)}
                            className='px-2.5 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/35 text-xs font-bold text-emerald-200 inline-flex items-center gap-1 cursor-pointer transition'
                          >
                            <Eye className='w-3.5 h-3.5' />
                            <span>إظهار</span>
                          </button>
                        ) : !isActive ? (
                          <button
                            type='button'
                            onClick={() => handleHideOrder(item)}
                            title='إخفاء الرحلة المنتهية أو الملغاة من السجل'
                            className='px-2.5 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/35 text-xs font-bold text-rose-200 inline-flex items-center gap-1 cursor-pointer transition'
                          >
                            <Trash2 className='w-3.5 h-3.5' />
                            <span>إخفاء</span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })()}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
      {/* ================================= */}
    </div>
  );
}
