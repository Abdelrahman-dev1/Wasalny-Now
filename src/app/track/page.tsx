'use client';
import { NiceSelect, type NiceSelectOption } from '@/components/NiceSelect';
import {
  Suspense,
  useSyncExternalStore,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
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
   Mic, MicOff,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Clock,
  EyeOff,
  Zap,
  Pencil,
  X,
  Check,
  MessageCircle,
  AlertTriangle,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { TelegramConnectBanner } from '@/components/TelegramConnectBanner';
import { SITE_CONFIG } from '../config/site';
import UnifiedAdBanner from '@/components/ads/UnifiedAdBanner';

interface UserProfileInfo {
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
  created_at?: string;
}

interface DriverSummaryInfo {
  id: string;
  vehicle_type: string;
  vehicle_plate?: string | null;
  approval_status: string;
  subscription_active: boolean;
  subscription_fee?: number | null;
  subscription_expires_at?: string | null;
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
// ============
// ============
// ============
// ============
const emptySubscribe = () => () => {};

function getSpeechSupportSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const win = window as any;
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
}

function getSpeechSupportServerSnapshot(): boolean {
  return false;
}

// ============
// ============
// ============
const ACTIVE_RIDE_STATUSES = ['open', 'accepted', 'arrived', 'in_progress'];
const ADMIN_WHATSAPP_NUMBER = '201016605189';

function getHiddenStorageKey(userId: string) {
  return `wasalny_hidden_rides_${userId}`;
}

function ProfileAndRidesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inspectedUserIdParam = searchParams.get('userId');

  const [codeInput, setCodeInput] = useState('');
  const [listSearch, setListSearch] = useState('');

  const [userId, setUserId] = useState<string | null>(null);
  const [isAdminInspecting, setIsAdminInspecting] = useState(false);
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

  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);

const [activeInfoTab, setActiveInfoTab] = useState<
  'phone' | 'email' | 'joined' | null
>(null);


// =======================
// =======================
// =======================
// =======================
// =======================
// =======================
// =======================
// =======================
// =======================
const [isListening, setIsListening] = useState(false);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const recognitionRef = useRef<any>(null);

const speechSupported = useSyncExternalStore(
  emptySubscribe,
  getSpeechSupportSnapshot,
  getSpeechSupportServerSnapshot,
);

useEffect(() => {
  return () => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // تجاهل أخطاء الإيقاف عند الخروج من الصفحة
    }
  };
}, []);

const handleToggleVoiceSearch = () => {
  if (typeof window === 'undefined') return;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const win = window as any;
  const SpeechRecognitionCtor =
    win.SpeechRecognition || win.webkitSpeechRecognition;

  if (!SpeechRecognitionCtor) return;

  if (isListening) {
    try {
      recognitionRef.current?.stop();
    } catch {
      // تجاهل
    }
    setIsListening(false);
    return;
  }

  const recognition = new SpeechRecognitionCtor();
  recognition.lang = 'ar-EG';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    setIsListening(true);
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  recognition.onresult = (event: any) => {
    const transcript = event?.results?.[0]?.[0]?.transcript || '';
    if (transcript.trim()) {
      setListSearch((prev) =>
        prev ? `${prev} ${transcript.trim()}` : transcript.trim(),
      );
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  recognition.onerror = (event: any) => {
    if (event?.error !== 'aborted') {
      console.warn('[VoiceSearch] error:', event?.error);
    }
    setIsListening(false);
  };

  recognition.onend = () => {
    setIsListening(false);
  };

  recognitionRef.current = recognition;

  try {
    recognition.start();
  } catch {
    setIsListening(false);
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
  const handleStartEditName = () => {
    if (isAdminInspecting || profile?.is_banned) return;
    setNameInput(profile?.full_name || '');
    setIsEditingName(true);
  };

  const handleSaveName = async () => {
    const trimmedName = nameInput.trim();
    if (!trimmedName || trimmedName === profile?.full_name || !profile?.id) {
      setIsEditingName(false);
      return;
    }

    try {
      setSavingName(true);
      const supabase = createClient();
      const { error } = await supabase
        .from('profiles')
        .update({ full_name: trimmedName })
        .eq('id', profile.id);

      if (error) throw error;

      setProfile((prev) => (prev ? { ...prev, full_name: trimmedName } : prev));
      setIsEditingName(false);
    } catch (err) {
      console.error('Error updating name:', err);
      setActionError('حصل خطأ أثناء تحديث الاسم، حاول مرة تانية.');
    } finally {
      setSavingName(false);
    }
  };

  const EGYPT_MOBILE_REGEX = /^01[0125][0-9]{8}$/;

  function getPhoneValidationError(rawPhone: string): string | null {
    const phone = rawPhone.trim();
    if (!phone) return 'أدخل رقم الهاتف أولاً.';
    if (!EGYPT_MOBILE_REGEX.test(phone)) {
      return 'أدخل 11 رقماً صحيحاً يبدأ بـ 010 أو 011 أو 012 أو 015.';
    }
    if (/^(\d)\1{10}$/.test(phone)) {
      return 'هذا الرقم غير حقيقي (أرقام مكررة بالكامل).';
    }
    if (/(\d)\1{5,}/.test(phone)) {
      return 'الرقم يبدو وهمياً بسبب تكرار أرقام متتالية بشكل غير طبيعي.';
    }
    const ascending = '01234567890123456789';
    const descending = '98765432109876543210';
    const lastEight = phone.slice(3);
    if (ascending.includes(lastEight) || descending.includes(lastEight)) {
      return 'الرقم يبدو وهمياً (تسلسل أرقام متتالي).';
    }
    if (/^(010|011|012|015)(\d\d)\2\2\2$/.test(phone)) {
      return 'الرقم يبدو وهمياً (نمط مكرر).';
    }
    const afterPrefix = phone.slice(3);
    const zeroCount = (afterPrefix.match(/0/g) || []).length;
    if (zeroCount >= 6) {
      return 'الرقم يحتوي على عدد أصفار غير طبيعي، تأكد من كتابته بشكل صحيح.';
    }
    return null;
  }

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

      // التحقق هل المستخدم الحالي أدمن وبيفتح بروفايل عميل تاني
      const isCurrentUserAdmin =
        user.email?.toLowerCase() === SITE_CONFIG.adminEmail.toLowerCase();

      let targetUserId = user.id;
      let inspectingOther = false;

      if (
        inspectedUserIdParam &&
        inspectedUserIdParam !== user.id &&
        isCurrentUserAdmin
      ) {
        targetUserId = inspectedUserIdParam;
        inspectingOther = true;
      }

      setIsAdminInspecting(inspectingOther);
      setUserId(targetUserId);

      const localHidden = inspectingOther ? [] : readLocalHidden(targetUserId);
      setHiddenIds(localHidden);

      const { data: profRow } = await supabase
        .from('profiles')
        .select(
          'id, full_name, phone, email, role, is_banned, ban_reason, warning_message, warning_at, strikes_count, created_at',
        )
        .eq('id', targetUserId)
        .maybeSingle();

      const { data: drvRow } = await supabase
        .from('drivers')
        .select(
          'id, vehicle_type, vehicle_plate, approval_status, subscription_active, subscription_fee, subscription_expires_at, rating_avg, completed_rides',
        )
        .eq('user_id', targetUserId)
        .maybeSingle();

      const drvTyped = (drvRow as DriverSummaryInfo | null) || null;
      setDriverInfo(drvTyped);

      const resolvedRole =
        !inspectingOther && isCurrentUserAdmin
          ? 'admin'
          : drvTyped
            ? 'driver'
            : profRow?.role || 'customer';

      setProfile(
        profRow
          ? ({ ...profRow, role: resolvedRole } as UserProfileInfo)
          : null,
      );

      const { data: customerRides } = await supabase
        .from('rides')
        .select(
          'id, tracking_code, pickup_address, pickup_landmark, dropoff_address, offered_price_egp, final_price_egp, wait_minutes, change_note, for_other_name, for_other_phone, status, created_at',
        )
        .eq('customer_id', targetUserId)
        .order('created_at', { ascending: false })
        .limit(60);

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
          .limit(60);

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
  }, [inspectedUserIdParam]);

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
    if (isAdminInspecting) return;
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
    if (!userId || isAdminInspecting) return;
    const nextHidden = hiddenIds.filter((id) => id !== rideId);
    writeLocalHidden(userId, nextHidden);
    setActionNotice('تمت إعادة إظهار الطلب في سجلك.');
  }

  type TimeRangeKey = 'all' | 'today' | 'week' | 'month';

  const isApprovedDriver = Boolean(
    driverInfo &&
    (driverInfo.approval_status === 'approved' || Boolean(driverInfo.id)),
  );

  const [profileRoleTab, setProfileRoleTab] = useState<'driver' | 'customer'>(
    'customer',
  );
  const [customerFilter, setCustomerFilter] = useState<string>('all');
  const [driverFilter, setDriverFilter] = useState<string>('all');
  const [timeRange, setTimeRange] = useState<TimeRangeKey>('all');

const effectiveRoleTab: 'driver' | 'customer' =
  isApprovedDriver && profileRoleTab === 'driver' ? 'driver' : 'customer';




  const activeFilter =
    effectiveRoleTab === 'driver' ? driverFilter : customerFilter;

  const setActiveFilter = (key: string) => {
    if (effectiveRoleTab === 'driver') {
      setDriverFilter(key);
    } else {
      setCustomerFilter(key);
    }
  };

  const customerRides = useMemo(() => {
    return (history || []).filter((item) => item.roleTag !== 'driver');
  }, [history]);

  const driverRides = useMemo(() => {
    if (!isApprovedDriver) return [];
    return (history || []).filter((item) => item.roleTag === 'driver');
  }, [history, isApprovedDriver]);

  const [referenceNow] = useState(() => Date.now());

  const isWithinTimeRange = useCallback(
    (item: HistoryRideRow, range: TimeRangeKey) => {
      if (range === 'all') return true;
      const rawDate = item.created_at;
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

  const sumCompletedPrices = useCallback(
    (items: HistoryRideRow[]) =>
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

  const customerFilterBoxes = useMemo(() => {
    const visibleCustomer = timeScopedCustomerRides.filter(
      (r) => !hiddenIds.includes(r.id),
    );

    return [
      {
        key: 'all',
        label: isAdminInspecting ? 'كل طلبات العميل' : 'كل طلباتي',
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
  }, [
    timeScopedCustomerRides,
    hiddenIds,
    customerSpentAmount,
    isAdminInspecting,
  ]);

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
  }, [timeScopedDriverRides, driverCompletedEarnings, hiddenIds]);

  const filterBoxes =
    effectiveRoleTab === 'driver' ? driverFilterBoxes : customerFilterBoxes;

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

  const handleSavePhone = async () => {
    if (isAdminInspecting || profile?.is_banned) return;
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

  const [currentPage, setCurrentPage] = useState(1);


const PAGE_SIZE_OPTIONS: NiceSelectOption<number>[] = [
  { value: 5, label: '5 رحلات', hint: 'عرض سريع ومختصر' },
  { value: 10, label: '10 رحلات', hint: 'العدد المتوازن الافتراضي' },
  { value: 20, label: '20 رحلة', hint: 'مناسب للشاشات الكبيرة' },
  { value: 50, label: '50 رحلة', hint: 'عرض مكثف للصفحة' },
];

const [pageSize, setPageSize] = useState<number>(5);

// استرجاع اختيار المستخدم من localStorage (اختياري ومفيد جدًا)
useEffect(() => {
  try {
    const saved = Number(localStorage.getItem('rides_page_size'));
    if ([5, 10, 20, 50].includes(saved)) {
      setPageSize(saved);
    }
  } catch {
    // تجاهل أي خطأ في التخزين المحلي
  }
}, []);

const handlePageSizeChange = (newSize: number) => {
  setPageSize(newSize);
  setCurrentPage(1); // رجوع لأول صفحة لتجنب صفحة فارغة
  try {
    localStorage.setItem('rides_page_size', String(newSize));
  } catch {
    // تجاهل
  }
};










  useEffect(() => {
    setCurrentPage(1);
  }, [listSearch, filteredRides.length]);

  const adminWhatsappAppealUrl = `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `السلام عليكم، حسابي في وصلني ناو (${profile?.full_name || ''} - ${profile?.phone || ''}) محظور وأرغب في التواصل مع الإدارة لمراجعة وفك الحظر.`,
  )}`;

  const isBanned = Boolean(profile?.is_banned);
// ===
// ===
const isDriverApproved = driverInfo?.approval_status === 'approved';
const isSubscriptionInactive =
  !isBanned && isDriverApproved && driverInfo?.subscription_active === false;

const adminWhatsappSubscriptionUrl = `https://wa.me/201016605189?text=${encodeURIComponent(
  `السلام عليكم، أنا سائق (${profile?.full_name || 'سائق'}) وأرغب في دفع وتفعيل الاشتراك الشهري على موقع وصلني ناو.`,
)}`;
// ===
// ===
// ===
  return (
    <div className='max-w-4xl mx-auto space-y-6'>
      {/* شريط معاينة الأدمن لحساب العميل */}
      {isAdminInspecting ? (
        <div className='p-4 rounded-2xl bg-indigo-950/75 border border-indigo-400/45 flex flex-wrap items-center justify-between gap-3 text-xs shadow-lg'>
          <div className='flex items-center gap-2.5 text-indigo-100'>
            <Eye className='w-4 h-4 text-indigo-300 shrink-0' />
            <span>
              وضع معاينة الإدارة: أنت تشاهد الآن الملف الشخصي الكامل وإحصائيات
              العميل{' '}
              <strong className='text-white'>
                ({profile?.full_name || 'بدون اسم'})
              </strong>{' '}
              • معرف الحساب: <code dir='ltr'>{userId}</code>
            </span>
          </div>
          <Link
            href='/admin/customers'
            className='px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold inline-flex items-center gap-1.5 transition'
          >
            <ArrowRight className='w-3.5 h-3.5' />
            <span>العودة لإدارة العملاء</span>
          </Link>
        </div>
      ) : null}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}

      {/* هيرو البروفايل الكامل */}
      <section className='rounded-3xl glass-panel p-6 sm:p-7 border border-slate-400/20 bg-gradient-to-br from-slate-950/95 via-slate-900/85 to-blue-950/35 space-y-5'>
        <UnifiedAdBanner placement='profile' maxItems={10} />
        {/* ================= */}
        {/* ================= */}
        {/* ================= */}
        {/* ================= */}

        <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 min-w-0'>
          {/* أيقونة البروفايل + الاسم والشارات */}
          <div className='flex items-start sm:items-center gap-2.5 sm:gap-3.5 min-w-0'>
            <div className='w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-gradient-to-br from-blue-600 to-emerald-600 flex items-center justify-center shadow-md shrink-0 mt-0.5 sm:mt-0'>
              <User className='w-5 h-5 sm:w-6 sm:h-6 text-white' />
            </div>

            <div className='space-y-1.5 min-w-0 flex-1'>
              {isEditingName && !isAdminInspecting && !isBanned ? (
                <div className='flex items-center gap-1.5 max-w-sm'>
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
                    className='flex-1 min-w-0 px-2.5 py-1 rounded-xl bg-slate-900 border border-emerald-500/50 text-white text-xs sm:text-sm font-bold outline-none focus:border-emerald-400'
                  />
                  <button
                    type='button'
                    onClick={handleSaveName}
                    disabled={savingName || !nameInput.trim()}
                    title='حفظ الاسم'
                    className='p-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white cursor-pointer transition shrink-0'
                  >
                    <Check className='w-3.5 h-3.5' />
                  </button>
                  <button
                    type='button'
                    onClick={() => setIsEditingName(false)}
                    disabled={savingName}
                    title='إلغاء'
                    className='p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer transition shrink-0'
                  >
                    <X className='w-3.5 h-3.5' />
                  </button>
                </div>
              ) : (
                <div className='flex items-center gap-1.5 sm:gap-2 min-w-0'>
                  <h1 className='text-base sm:text-xl font-extrabold text-white truncate leading-snug'>
                    {profile?.full_name || 'بروفايل المستخدم'}
                  </h1>
                  {!isAdminInspecting && !isBanned && userId ? (
                    <button
                      type='button'
                      onClick={handleStartEditName}
                      title='تعديل الاسم'
                      aria-label='تعديل الاسم'
                      className='p-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white cursor-pointer transition shrink-0'
                    >
                      <Pencil className='w-3.5 h-3.5' />
                    </button>
                  ) : null}
                </div>
              )}

              {/* شارات الدور والحالة والإنذارات */}
              {profile?.role ||
              profile ||
              ((profile as { strikes_count?: number | null } | null)
                ?.strikes_count || 0) > 0 ? (
                <div className='flex flex-wrap items-center gap-1'>
                  {profile?.role ? (
                    <span className='px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-extrabold bg-blue-500/20 text-blue-200 border border-blue-400/35 leading-tight'>
                      {profile.role === 'admin'
                        ? 'مدير النظام'
                        : profile.role === 'driver'
                          ? 'سائق'
                          : 'عميل'}
                    </span>
                  ) : null}

                  {profile ? (
                    isBanned ? (
                      <span className='px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-rose-500/20 text-rose-200 border border-rose-400/35 leading-tight'>
                        حساب موقوف / محظور
                      </span>
                    ) : (
                      <span className='px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 leading-tight'>
                        حساب نشط
                      </span>
                    )
                  ) : null}

                  {(profile?.strikes_count || 0) > 0 ? (
                    <span className='px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-amber-500/20 text-amber-200 border border-amber-400/35 leading-tight'>
                      إنذارات: {profile?.strikes_count}
                    </span>
                  ) : null}
                </div>
              ) : null}

              <p className='text-[11px] sm:text-xs text-slate-300 leading-relaxed'>
                {isAdminInspecting
                  ? 'بيانات الهوية الكاملة، إحصائيات الرحلات، سجل النشاط، وحالة الحساب'
                  : userId
                    ? 'ملفك الشخصي الكامل، إحصائيات رحلاتك، فلاتر السجل، والتتبع السريع'
                    : 'سجّل دخولك لعرض بيانات بروفايلك وسجل رحلاتك بالكامل'}
              </p>
            </div>
          </div>

          {/* أزرار الإجراءات */}
          <div className='flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0'>
            {userId && !isBanned && !isAdminInspecting ? (
              <Link
                href='/order/new'
                className='px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1.5 transition whitespace-nowrap'
              >
                <Zap className='w-3.5 h-3.5 shrink-0' />
                <span>طلب جديد</span>
              </Link>
            ) : null}

            {profile?.role === 'admin' && !isAdminInspecting ? (
              <Link
                href='/admin'
                className='px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-rose-600/25 hover:bg-rose-600/40 border border-rose-400/35 text-rose-200 text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1.5 transition whitespace-nowrap'
              >
                <LayoutDashboard className='w-3.5 h-3.5 shrink-0' />
                <span>لوحة الأدمن</span>
              </Link>
            ) : null}

            {!userId ? (
              <Link
                href='/login?next=/track'
                className='px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-xs font-extrabold transition whitespace-nowrap'
              >
                تسجيل الدخول
              </Link>
            ) : null}
          </div>
        </div>

        {/* ================= */}

        {/* ================= */}
        {/* ================= */}
        {/* ================= */}
        {/* ================= */}

        {/* بيانات الهوية والتواصل في سطر واحد مع فتح القيمة عند الضغط */}
        {userId ? (
          <div className='pt-2.5 border-t border-slate-400/15 space-y-2 text-[11px] sm:text-xs min-w-0'>
            <div className='grid grid-cols-3 gap-1.5 sm:gap-2'>
              <button
                type='button'
                onClick={() => {
                  setActiveInfoTab((prev) =>
                    prev === 'phone' ? null : 'phone',
                  );
                  if (activeInfoTab === 'phone') {
                    setIsEditingPhone(false);
                  }
                }}
                aria-expanded={activeInfoTab === 'phone'}
                className={`px-2 py-2 sm:px-3 sm:py-2 rounded-xl border flex items-center justify-center gap-1.5 font-bold transition cursor-pointer min-w-0 ${
                  activeInfoTab === 'phone'
                    ? 'bg-blue-500/20 border-blue-400/50 text-blue-200 ring-1 ring-blue-400/30'
                    : 'bg-slate-950/70 hover:bg-slate-900/90 border-slate-800/90 text-slate-200'
                }`}
              >
                <Phone className='w-3.5 h-3.5 text-blue-400 shrink-0' />
                <span className='truncate'>الهاتف</span>
              </button>

              <button
                type='button'
                onClick={() => {
                  setIsEditingPhone(false);
                  setActiveInfoTab((prev) =>
                    prev === 'email' ? null : 'email',
                  );
                }}
                aria-expanded={activeInfoTab === 'email'}
                className={`px-2 py-2 sm:px-3 sm:py-2 rounded-xl border flex items-center justify-center gap-1.5 font-bold transition cursor-pointer min-w-0 ${
                  activeInfoTab === 'email'
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 ring-1 ring-emerald-400/30'
                    : 'bg-slate-950/70 hover:bg-slate-900/90 border-slate-800/90 text-slate-200'
                }`}
              >
                <ShieldCheck className='w-3.5 h-3.5 text-emerald-400 shrink-0' />
                <span className='truncate'>البريد</span>
              </button>

              <button
                type='button'
                onClick={() => {
                  setIsEditingPhone(false);
                  setActiveInfoTab((prev) =>
                    prev === 'joined' ? null : 'joined',
                  );
                }}
                aria-expanded={activeInfoTab === 'joined'}
                className={`px-2 py-2 sm:px-3 sm:py-2 rounded-xl border flex items-center justify-center gap-1.5 font-bold transition cursor-pointer min-w-0 ${
                  activeInfoTab === 'joined'
                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-200 ring-1 ring-sky-400/30'
                    : 'bg-slate-950/70 hover:bg-slate-900/90 border-slate-800/90 text-slate-200'
                }`}
              >
                <Clock className='w-3.5 h-3.5 text-sky-400 shrink-0' />
                <span className='truncate'>الانضمام</span>
              </button>
            </div>
            {/* ===================== */}
            {/* ===================== */}
            {/* ===================== */}
            {/* ===================== */}
            {/* ===================== */}
            {/* ===================== */}
            {/* ===================== */}
            {/* ===================== */}
            {/* ===================== */}
            {/* ===================== */}
            {/* ===================== */}
            {activeInfoTab === 'phone' ? (
              <div className='px-3 py-2.5 rounded-xl bg-slate-950/85 border border-slate-800/90 flex flex-col gap-2 min-w-0'>
                <div className='flex items-center justify-between gap-2 min-w-0'>
                  <span className='text-slate-400 text-[10px] sm:text-[11px] shrink-0'>
                    رقم الهاتف:
                  </span>

                  {!isEditingPhone ? (
                    <div className='flex items-center gap-2 min-w-0'>
                      <span
                        dir='ltr'
                        className='font-extrabold text-white text-xs truncate'
                      >
                        {profile?.phone || 'غير مسجل'}
                      </span>

                      {!profile?.phone && !isBanned && !isAdminInspecting ? (
                        <button
                          type='button'
                          onClick={() => {
                            setPhoneInput('');
                            setIsEditingPhone(true);
                          }}
                          className='px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-emerald-400 text-[10px] font-bold cursor-pointer transition shrink-0 whitespace-nowrap'
                        >
                          + إضافة رقم
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {profile?.phone ? (
                  <p className='text-[10px] sm:text-[11px] text-amber-200/85 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5 leading-snug'>
                    الرقم موثق ومقفول لمنع التلاعب؛ لتغييره تواصل مع الدعم الفني
                    أو الإدارة.
                  </p>
                ) : null}

                {!profile?.phone && isEditingPhone ? (
                  <div className='space-y-1.5'>
                    <div className='flex items-center gap-1.5 min-w-0'>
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
                        className='w-28 sm:w-32 min-w-0 px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs font-bold focus:outline-none focus:border-emerald-500'
                      />
                      <button
                        type='button'
                        disabled={
                          savingPhone ||
                          Boolean(getPhoneValidationError(phoneInput))
                        }
                        onClick={handleSavePhone}
                        className='px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-[10px] font-bold cursor-pointer transition shrink-0 whitespace-nowrap'
                      >
                        {savingPhone ? 'حفظ...' : 'حفظ'}
                      </button>
                      <button
                        type='button'
                        disabled={savingPhone}
                        onClick={() => setIsEditingPhone(false)}
                        className='px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold cursor-pointer transition shrink-0 whitespace-nowrap'
                      >
                        إلغاء
                      </button>
                    </div>

                    {phoneInput.length > 0 &&
                    getPhoneValidationError(phoneInput) ? (
                      <p className='text-[10px] text-rose-300 leading-snug'>
                        {getPhoneValidationError(phoneInput)}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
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
            {/* ================== */}
            {/* ================== */}
            {/* ================== */}
            {/* ================== */}

            {activeInfoTab === 'email' ? (
              <div className='px-3 py-2.5 rounded-xl bg-slate-950/85 border border-slate-800/90 flex items-center justify-between gap-2 min-w-0'>
                <span className='text-slate-400 text-[10px] sm:text-[11px] shrink-0'>
                  البريد الإلكتروني:
                </span>
                <span className='font-bold text-slate-200 text-xs truncate'>
                  {profile?.email || 'مرتبط بالحساب'}
                </span>
              </div>
            ) : null}

            {activeInfoTab === 'joined' ? (
              <div className='px-3 py-2.5 rounded-xl bg-slate-950/85 border border-slate-800/90 flex items-center justify-between gap-2 min-w-0'>
                <span className='text-slate-400 text-[10px] sm:text-[11px] shrink-0'>
                  تاريخ الانضمام:
                </span>
                <span className='font-bold text-slate-200 text-xs truncate'>
                  {profile?.created_at
                    ? new Date(profile.created_at).toLocaleDateString('ar-EG', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })
                    : 'حساب مفعل'}
                </span>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* ================= */}

        {/* ================= */}
        {/* ================= */}
        {/* ================= */}
        {/* ================= */}
        {/* ================= */}

        {/* تنبيه وربط تليجرام الخاص بالعميل */}
        {userId && !isBanned && !isAdminInspecting ? (
          <div className='min-w-0'>
            <TelegramConnectBanner userId={userId} />
          </div>
        ) : null}

        {/* رسالة تنبيه إداري للعميل (إن وجدت) */}
        {profile?.warning_message ? (
          <details className='group rounded-xl bg-amber-950/50 border border-amber-400/45 text-[11px] sm:text-xs text-amber-100 min-w-0'>
            <summary className='list-none px-3 py-2 flex items-center justify-between gap-2 cursor-pointer select-none'>
              <div className='flex items-center gap-1.5 font-extrabold text-amber-300 min-w-0'>
                <AlertTriangle className='w-3.5 h-3.5 text-amber-400 shrink-0' />
                <span className='truncate'>تنبيه إداري هام لحسابك</span>
              </div>
              <div className='flex items-center gap-2 shrink-0'>
                {profile.warning_at ? (
                  <span className='text-[10px] text-amber-300/80 whitespace-nowrap'>
                    {new Date(profile.warning_at).toLocaleDateString('ar-EG', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                ) : null}
                <span className='text-[10px] text-amber-200/80 group-open:hidden'>
                  عرض
                </span>
                <span className='hidden text-[10px] text-amber-200/80 group-open:inline'>
                  إخفاء
                </span>
              </div>
            </summary>
            <div className='px-3 pb-2.5 pt-1.5 border-t border-amber-400/20 leading-relaxed text-amber-100 font-medium'>
              {profile.warning_message}
            </div>
          </details>
        ) : null}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}

        {/* رسالة الحظر الفعلي + التواصل مع الإدارة واتساب */}
        {isBanned ? (
          <div className='px-3 py-2.5 sm:p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/50 text-[11px] sm:text-xs text-rose-100 space-y-2 min-w-0'>
            <div className='flex items-start gap-2 min-w-0'>
              <ShieldAlert className='w-4 h-4 text-rose-400 shrink-0 mt-0.5' />
              <div className='space-y-1 min-w-0 flex-1'>
                <h3 className='text-xs sm:text-sm font-extrabold text-white leading-snug'>
                  تم حظر هذا الحساب وإيقاف الصلاحيات
                </h3>
                <p className='text-rose-200 leading-relaxed'>
                  <span className='text-rose-300/85'>سبب الحظر:</span>{' '}
                  <strong className='text-rose-100 font-bold'>
                    {profile?.ban_reason || 'مخالفة شروط وسياسات الاستخدام.'}
                  </strong>
                </p>
                <p className='text-rose-200/80 text-[10px] sm:text-[11px] leading-snug'>
                  الاطلاع على السجل فقط؛ لفك الحظر تواصل مع الإدارة:
                </p>
              </div>
            </div>

            {!isAdminInspecting ? (
              <div className='pt-0.5 flex flex-wrap items-center gap-2'>
                <a
                  href={adminWhatsappAppealUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='w-full sm:w-auto justify-center px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition whitespace-nowrap'
                >
                  <MessageCircle className='w-3.5 h-3.5 shrink-0' />
                  <span>تواصل مع الإدارة عبر واتساب (01016605189)</span>
                </a>
              </div>
            ) : null}
          </div>
        ) : null}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* تنبيه إيقاف الاشتراك الشهري للسائق المقبول */}
        {isSubscriptionInactive ? (
          <div className='px-3 py-2.5 sm:p-3.5 rounded-xl bg-amber-950/50 border border-amber-500/45 text-[11px] sm:text-xs text-amber-100 space-y-2 min-w-0'>
            <div className='flex items-start gap-2 min-w-0'>
              <ShieldAlert className='w-4 h-4 text-amber-400 shrink-0 mt-0.5' />
              <div className='space-y-1 min-w-0 flex-1'>
                <h3 className='text-xs sm:text-sm font-extrabold text-white leading-snug'>
                  اشتراك السائق غير نشط حاليًا
                </h3>
                <p className='text-amber-200 leading-relaxed'>
                  حسابك مقبول كسائق، ولكن تم إيقاف استقبال الطلبات مؤقتًا لحين
                  دفع وتفعيل الاشتراك الشهري مع الإدارة.
                </p>
                {(Number(driverInfo?.subscription_fee || 0) > 0 ||
                  driverInfo?.subscription_expires_at) && (
                  <div className='flex flex-wrap items-center gap-3 pt-0.5 text-[10px] sm:text-[11px] text-amber-200/90 font-semibold'>
                    {Number(driverInfo?.subscription_fee || 0) > 0 && (
                      <span>
                        قيمة الاشتراك:{' '}
                        {Number(driverInfo?.subscription_fee).toLocaleString(
                          'ar-EG',
                        )}{' '}
                        ج.م
                      </span>
                    )}
                    {driverInfo?.subscription_expires_at && (
                      <span>
                        تاريخ الانتهاء:{' '}
                        {new Date(
                          driverInfo.subscription_expires_at,
                        ).toLocaleDateString('ar-EG')}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {!isAdminInspecting ? (
              <div className='pt-0.5 flex flex-wrap items-center gap-2'>
                <a
                  href={adminWhatsappSubscriptionUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                  className='w-full sm:w-auto justify-center px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition whitespace-nowrap'
                >
                  <MessageCircle className='w-3.5 h-3.5 shrink-0' />
                  <span>تواصل واتساب لدفع وتفعيل الاشتراك</span>
                </a>
              </div>
            ) : null}
          </div>
        ) : null}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ================ */}
        {/* ملف السائق المضغوط */}
        {driverInfo ? (
          <div className='px-3 py-2.5 sm:p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[11px] sm:text-xs min-w-0'>
            <div className='flex items-start sm:items-center gap-2 min-w-0 flex-1'>
              <Truck className='w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-400 shrink-0 mt-0.5 sm:mt-0' />

              <div className='flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1.5 sm:gap-x-2 sm:gap-y-1 leading-snug min-w-0'>
                <span className='inline-flex flex-wrap items-center gap-1 min-w-0'>
                  <span className='text-emerald-200/80 shrink-0'>
                    ملف السائق:
                  </span>
                  <strong className='text-slate-100 font-bold break-words'>
                    {driverInfo.vehicle_type}
                  </strong>
                  {driverInfo.vehicle_plate ? (
                    <span
                      dir='ltr'
                      className='px-1.5 py-0.5 rounded bg-slate-900/75 border border-emerald-500/20 text-[10px] font-mono text-emerald-200 shrink-0'
                    >
                      {driverInfo.vehicle_plate}
                    </span>
                  ) : null}
                </span>

                <span className='hidden sm:inline text-emerald-500/50'>•</span>

                <div className='flex flex-wrap items-center gap-1.5 sm:gap-2'>
                  <span className='inline-flex items-center gap-1'>
                    <span className='text-emerald-200/80'>الاعتماد:</span>
                    <strong
                      className={`px-1.5 py-0.5 rounded-md text-[10px] sm:text-[11px] font-bold border ${
                        driverInfo.approval_status === 'approved'
                          ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                          : driverInfo.approval_status === 'pending'
                            ? 'bg-amber-500/15 border-amber-400/30 text-amber-200'
                            : driverInfo.approval_status === 'rejected' ||
                                driverInfo.approval_status === 'suspended'
                              ? 'bg-rose-500/15 border-rose-400/30 text-rose-200'
                              : 'bg-slate-800/80 border-slate-700 text-slate-200'
                      }`}
                    >
                      {driverInfo.approval_status === 'approved'
                        ? 'معتمد'
                        : driverInfo.approval_status === 'pending'
                          ? 'قيد المراجعة'
                          : driverInfo.approval_status === 'rejected'
                            ? 'مرفوض'
                            : driverInfo.approval_status === 'cancelled' ||
                                driverInfo.approval_status === 'canceled'
                              ? 'ملغي'
                              : driverInfo.approval_status === 'suspended'
                                ? 'موقوف'
                                : driverInfo.approval_status}
                    </strong>
                  </span>

                  <span className='hidden sm:inline text-emerald-500/50'>
                    •
                  </span>

                  <span className='inline-flex items-center gap-1'>
                    <span className='text-emerald-200/80'>التقييم:</span>
                    <strong className='text-amber-300 font-bold tabular-nums'>
                      {Number(driverInfo.rating_avg || 5).toFixed(1)} ★
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            {!isBanned && !isAdminInspecting ? (
              <Link
                href='/driver'
                className='w-full sm:w-auto text-center px-3.5 py-2 sm:py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-xs font-bold transition shrink-0 whitespace-nowrap'
              >
                فتح بوابة السائق
              </Link>
            ) : null}
          </div>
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
      </section>
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}
      {/* ================== */}

      {/* بوكسات الفلاتر التفاعلية */}
      <section className='space-y-2 min-w-0'>
        {/* رأس القسم + التبديل + تحديث السجل */}
        <div className='flex items-center justify-between gap-2 min-w-0'>
          <h2 className='text-xs sm:text-sm font-extrabold text-white truncate'>
            {effectiveRoleTab === 'driver'
              ? 'تحليلات ومشاوير السواق'
              : isAdminInspecting
                ? 'تصنيف طلبات العميل'
                : 'تصنيف طلباتي كعميل'}
          </h2>

          <button
            type='button'
            onClick={loadProfileAndHistory}
            className='px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[10px] sm:text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer transition shrink-0 whitespace-nowrap'
          >
            <RefreshCw className='w-3 h-3 shrink-0' />
            <span>تحديث السجل</span>
          </button>
        </div>

        {/* تبديل شغل السواق / الطلبات كعميل */}
        {isApprovedDriver ? (
          <div className='grid grid-cols-2 gap-1.5 sm:inline-flex rounded-xl bg-slate-900/90 p-1 border border-slate-800 w-full sm:w-auto'>
            <button
              type='button'
              onClick={() => setProfileRoleTab('driver')}
              className={`px-2.5 py-1 rounded-lg text-[10px] sm:text-xs font-bold transition cursor-pointer truncate ${
                profileRoleTab === 'driver'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              شغل السواق ({timeScopedDriverRides.length})
            </button>
            <button
              type='button'
              onClick={() => setProfileRoleTab('customer')}
              className={`px-2.5 py-1 rounded-lg text-[10px] sm:text-xs font-bold transition cursor-pointer truncate ${
                profileRoleTab === 'customer'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              الطلبات كعميل ({timeScopedCustomerRides.length})
            </button>
          </div>
        ) : null}

        {/* فلتر الفترة الزمنية */}
        <div className='flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar'>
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
                className={`px-2.5 py-1 rounded-lg text-[10px] sm:text-xs font-bold border transition whitespace-nowrap cursor-pointer shrink-0 ${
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

        {/* بوكسات التصنيف */}
        <div className='grid grid-cols-3 sm:grid-cols-3 md:grid-cols-6 gap-1.5 sm:gap-2'>
          {filterBoxes.map((box) => {
            const isSelected = activeFilter === box.key;
            return (
              <button
                key={box.key}
                type='button'
                onClick={() => setActiveFilter(box.key)}
                className={`px-2 py-2 sm:p-2.5 rounded-xl border text-right transition cursor-pointer min-w-0 ${
                  isSelected
                    ? `${box.accentClass} ring-1 ring-white/45`
                    : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <span className='text-sm sm:text-base font-black block leading-tight'>
                  {box.count}
                </span>
                <span className='text-[10px] sm:text-xs font-bold block mt-0.5 truncate leading-snug'>
                  {box.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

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
      {/* البحث السريع برقم التتبع المباشر */}
      {/* <form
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
      </form> */}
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
      {/* قائمة الرحلات */}
      {(() => {
        const VISIBLE_PAGE_NUMBERS = 3;
        const totalItems = filteredRides.length;
        const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
        const activePage = Math.min(Math.max(1, currentPage), totalPages);
        const startIndex = (activePage - 1) * pageSize;
        const endIndex = Math.min(startIndex + pageSize, totalItems);
        const paginatedRides = filteredRides.slice(startIndex, endIndex);

        const halfWindow = Math.floor(VISIBLE_PAGE_NUMBERS / 2);
        let windowStart = Math.max(1, activePage - halfWindow);
        const windowEnd = Math.min(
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
            <div className='flex flex-col gap-3 pb-3.5 border-b border-slate-800/80'>
              <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-3'>
                <div className='flex flex-wrap items-center gap-2.5'>
                  <h2 className='text-base sm:text-lg font-extrabold text-white flex items-center gap-2'>
                    <span className='w-2.5 h-2.5 rounded-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-fuchsia-400 inline-block' />
                    <span>سجل الرحلات ({totalItems})</span>
                  </h2>

                  {!loading && totalItems > 0 ? (
                    <span className='inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-emerald-500/15 via-cyan-500/15 to-fuchsia-500/15 border border-cyan-400/30 text-[11px] font-bold text-cyan-200 tabular-nums'>
                      <span>
                        عرض {startIndex + 1}–{endIndex} من {totalItems}
                      </span>
                    </span>
                  ) : null}
                </div>

                {/* البحث النصي والصوتي */}
                <div className='relative w-full sm:w-64'>
                  <Search className='w-3.5 h-3.5 text-cyan-300/80 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none' />

                  <input
                    type='text'
                    value={listSearch}
                    onChange={(e) => setListSearch(e.target.value)}
                    placeholder={
                      isListening
                        ? 'جاري الاستماع...'
                        : 'ابحث بالكود أو العنوان...'
                    }
                    className={`w-full pr-8 py-1.5 rounded-xl bg-slate-900/90 border text-xs text-white placeholder:text-slate-400 outline-none transition ${
                      speechSupported ? 'pl-8' : 'pl-3'
                    } ${
                      isListening
                        ? 'border-rose-400/80 ring-1 ring-rose-400/30'
                        : 'border-slate-700/90 focus:border-emerald-400'
                    }`}
                  />

                  {speechSupported ? (
                    <button
                      type='button'
                      onClick={handleToggleVoiceSearch}
                      title={
                        isListening ? 'إيقاف التسجيل الصوتي' : 'بحث بالصوت'
                      }
                      aria-label={
                        isListening ? 'إيقاف التسجيل الصوتي' : 'بحث بالصوت'
                      }
                      className={`absolute left-2 top-1/2 -translate-y-1/2 p-1 rounded-lg transition cursor-pointer ${
                        isListening
                          ? 'bg-rose-500/20 text-rose-300 animate-pulse'
                          : 'text-slate-400 hover:text-emerald-300 hover:bg-white/5'
                      }`}
                    >
                      {isListening ? (
                        <MicOff className='w-3.5 h-3.5' />
                      ) : (
                        <Mic className='w-3.5 h-3.5' />
                      )}
                    </button>
                  ) : null}
                </div>
              </div>

              {/* شريط التحكم في عدد العناصر والـ Pagination */}
              {!loading && totalItems > 0 ? (
                <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1 text-xs'>
                  <div className='flex flex-wrap items-center justify-between sm:justify-start gap-2.5'>
                    <NiceSelect<number>
                      value={pageSize}
                      onChange={handlePageSizeChange}
                      options={PAGE_SIZE_OPTIONS}
                      prefixLabel='لكل صفحة:'
                      placeholder='اختر العدد'
                      title='عدد الرحلات في الصفحة'
                      disabled={PAGE_SIZE_OPTIONS.length === 0}
                      buttonClassName='px-2.5 py-1 rounded-lg bg-slate-900/95 border-slate-700/90 text-[11px]'
                      align='right'
                    />

                    <span className='text-[11px] text-slate-400 font-semibold tabular-nums'>
                      صفحة{' '}
                      <strong className='text-slate-200'>{activePage}</strong>{' '}
                      من{' '}
                      <strong className='text-slate-200'>{totalPages}</strong>
                    </span>
                  </div>

                  {totalPages > 1 ? (
                    <div className='flex items-center justify-end gap-1.5 max-w-full'>
                      <button
                        type='button'
                        disabled={activePage <= 1}
                        onClick={() =>
                          setCurrentPage((p) => Math.max(1, p - 1))
                        }
                        className='px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700/90 text-[11px] font-bold text-slate-200 shrink-0 cursor-pointer transition'
                      >
                        السابق
                      </button>

                      <div
                        dir='ltr'
                        className='flex items-center gap-1 max-w-[116px] overflow-x-auto pb-0.5 [scrollbar-width:thin] [scrollbar-color:#22d3ee_transparent] [&::-webkit-scrollbar]:h-1 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-slate-900/70 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gradient-to-r [&::-webkit-scrollbar-thumb]:from-emerald-400 [&::-webkit-scrollbar-thumb]:via-cyan-400 [&::-webkit-scrollbar-thumb]:to-fuchsia-500'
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
                  ) : null}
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
              <div className='max-h-[320px] overflow-y-auto pl-1.5 pr-1 space-y-3 rounded-2xl [scrollbar-width:thin] [scrollbar-color:#22d3ee_#0f172a] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-slate-900/80 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gradient-to-b [&::-webkit-scrollbar-thumb]:from-emerald-400 [&::-webkit-scrollbar-thumb]:via-cyan-400 [&::-webkit-scrollbar-thumb]:to-fuchsia-500'>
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
                    item.for_other_name || '',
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
                        {!isBanned && !isAdminInspecting ? (
                          <Link
                            href={`/order/new?repeat=${item.id}`}
                            className='px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-white inline-flex items-center gap-1 transition'
                          >
                            <Repeat className='w-3.5 h-3.5 text-emerald-300' />
                            <span>إعادة</span>
                          </Link>
                        ) : null}

                        <Link
                          href={`/orders/${item.id}`}
                          className='px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-xs font-bold text-white inline-flex items-center gap-1 shadow-md shadow-cyan-950/40 transition'
                        >
                          <span>فتح</span>
                          <ArrowLeft className='w-3.5 h-3.5' />
                        </Link>

                        {!isAdminInspecting ? (
                          isHidden ? (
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
                          ) : null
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
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
    </div>
  );
}

export default function ProfileAndRidesPage() {
  return (
    <Suspense
      fallback={
        <div className='max-w-4xl mx-auto rounded-3xl glass-panel p-8 text-center text-slate-300 text-sm'>
          جاري تحميل البروفايل...
        </div>
      }
    >
      <ProfileAndRidesContent />
    </Suspense>
  );
}
