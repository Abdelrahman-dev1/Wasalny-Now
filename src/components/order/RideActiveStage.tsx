'use client';

import { useEffect, useRef, useState } from 'react';
import {
  PhoneCall,
  MessageCircle,
  Copy,
  Check,
  Share2,
  ShieldAlert,
  MapPin,
  Navigation,
  Clock,
  Banknote,
  UserPlus,
  CheckCircle2,
  Flag,
  Ban,
  AlertTriangle,
  Car,
  Star,
  Award,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import UnifiedAdBanner from '../ads/UnifiedAdBanner';

export interface ActiveDriverProfile {
  id: string;
  user_id?: string;
  full_name: string | null;
  phone: string | null;
  vehicle_type: string;
  rating_avg: number;
  completed_rides?: number | null;
  village_name?: string | null;
}

export interface ActiveCustomerProfile {
  id: string;
  full_name: string | null;
  phone: string | null;
}

export interface ActiveRideDetails {
  id: string;
  tracking_code: string;
  village_name?: string | null;
  ride_type: 'passenger' | 'parcel' | 'home_orders';
  home_order_details?: string | null;
  pickup_address: string;
  pickup_landmark?: string | null;
  dropoff_address: string;
  offered_price_egp: number;
  final_price_egp?: number | null;
  round_trip_wait10?: boolean;
  wait_minutes?: number | null;
  change_note?: string | null;
  for_other_name?: string | null;
  for_other_phone?: string | null;
  beneficiary_name?: string | null;
  beneficiary_phone?: string | null;
  scheduled_for?: string | null;
  delivery_pin?: string | null;
  status: string;
}

interface RideActiveStageProps {
  ride: ActiveRideDetails;
  viewerRole: 'customer' | 'driver';
  driverProfile?: ActiveDriverProfile | null;
  customerProfile?: ActiveCustomerProfile | null;
  busyAction?: boolean;
  onMarkArrived?: () => Promise<void> | void;
  onCompleteRide: (pinInput?: string) => Promise<void> | void;
  onRequestCancelOrApologize: () => void;
  onOpenReportModal: () => void;
  onTriggerSos: (coords: {
    lat: number | null;
    lng: number | null;
  }) => Promise<void> | void;
}

const ACTIVE_STEPS = [
  {
    key: 'accepted',
    label: 'تم القبول',
    activeMessage: 'السائق قبل طلبك وفي طريقه إليك الآن.',
  },
  {
    key: 'arrived',
    label: 'وصل لك',
    activeMessage: 'السائق وصل عندك بره؛ تفضل بالخروج أو تسليم الأمانة.',
  },
  {
    key: 'completed',
    label: 'تمت الرحلة',
    activeMessage: 'تم إنهاء الرحلة بنجاح، نتمنى لك رحلة سعيدة.',
  },
] as const;

const stepOrder: Record<string, number> = {
  accepted: 0,
  arrived: 1,
  in_progress: 1,
  completed: 2,
};

function formatEgyptPhone(raw?: string | null): string {
  if (!raw) return '';
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('01') && digits.length === 11) {
    digits = '2' + digits;
  } else if (digits.startsWith('1') && digits.length === 10) {
    digits = '20' + digits;
  }
  return digits;
}

function getLiveLocation(): Promise<{
  lat: number | null;
  lng: number | null;
}> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      resolve({ lat: null, lng: null });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }),
      () => resolve({ lat: null, lng: null }),
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 10000 },
    );
  });
}

export function RideActiveStage({
  ride,
  viewerRole,
  driverProfile,
  customerProfile,
  busyAction = false,
  onMarkArrived,
  onCompleteRide,
  onRequestCancelOrApologize,
  onOpenReportModal,
  onTriggerSos,
}: RideActiveStageProps) {
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [sharingFamily, setSharingFamily] = useState(false);
  const [sendingSos, setSendingSos] = useState(false);
  const agreedPrice = ride.final_price_egp || ride.offered_price_egp;
  const driverPhone = driverProfile?.phone || '';
  const driverWa = formatEgyptPhone(driverPhone);
  const customerPhone = customerProfile?.phone || '';
  const customerWa = formatEgyptPhone(customerPhone);
  // ===========================
  // ===========================

const [copiedCode, setCopiedCode] = useState(false);

const handleCopyCode = async () => {
  if (!completionCode) return;
  try {
    await navigator.clipboard.writeText(String(completionCode));
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  } catch {
    // تجاهل بصمت لو المتصفح منع الحافظة
  }
};

  // ===========================
  // ===========================
  // ===========================
  const [completionCode, setCompletionCode] = useState<string | null>(null);

  const currentRideId = ride?.id ?? null;
  const currentRideStatus = ride?.status ?? null;

  useEffect(() => {
    if (!currentRideId || viewerRole !== 'customer') return;
    if (
      !['accepted', 'arrived', 'in_progress'].includes(
        String(currentRideStatus || ''),
      )
    ) {
      return;
    }

    let active = true;

    const fetchCode = async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from('ride_completion_codes')
        .select('code')
        .eq('ride_id', currentRideId)
        .maybeSingle();

      if (active && data?.code) {
        setCompletionCode(data.code);
      }
    };

    void fetchCode();

    return () => {
      active = false;
    };
  }, [currentRideId, currentRideStatus, viewerRole]);
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================

  type FloatingToast = {
    id: number;
    message: string;
    tone: 'success' | 'error' | 'info';
  };

  const [floatingToast, setFloatingToast] = useState<FloatingToast | null>(
    null,
  );
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function showFloatingToast(
    message: string,
    tone: FloatingToast['tone'] = 'info',
    durationMs = 4000,
  ) {
    setFloatingToast({ id: Date.now(), message, tone });

    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }

    toastTimerRef.current = setTimeout(() => {
      setFloatingToast(null);
    }, durationMs);
  }

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
  const waitText =
    (ride.wait_minutes || 0) > 0
      ? `ذهاب وعودة (انتظار ${ride.wait_minutes} دقيقة)`
      : ride.round_trip_wait10
        ? 'ذهاب وعودة (انتظار 10 دقائق)'
        : 'ذهاب فقط / بدون انتظار';

  const normalizedStatus =
    ride.status === 'in_progress' ? 'arrived' : ride.status;

  const currentStepIndex = Math.max(
    0,
    ACTIVE_STEPS.findIndex((s) => s.key === normalizedStatus),
  );

  const currentStepInfo = ACTIVE_STEPS[currentStepIndex] ?? ACTIVE_STEPS[0];
  function handleCopy(text: string) {
    if (!text || typeof window === 'undefined') return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedPhone(true);
    setTimeout(() => setCopiedPhone(false), 1800);
  }
  // ====
  // ====
  // ====
  // ====
  // ====
  // ====
  // ===
  async function handleSosClick() {
    setSendingSos(true);
    try {
      const coords = await getLiveLocation();
      await onTriggerSos(coords);

      const hasCoords = coords.lat !== null && coords.lng !== null;
      showFloatingToast(
        hasCoords
          ? 'تم إرسال بلاغ الطوارئ SOS مع موقعك الحالي.'
          : 'تم إرسال بلاغ الطوارئ SOS (بدون إحداثيات GPS).',
        'success',
        4500,
      );
    } catch {
      showFloatingToast(
        'تعذر إرسال بلاغ الطوارئ؛ حاول مرة أخرى.',
        'error',
        4500,
      );
    } finally {
      setSendingSos(false);
    }
  }
  // ===

  // ====
  async function handleShareWithFamily() {
    setSharingFamily(true);
    try {
      const coords = await getLiveLocation();
      const orderUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}/orders/${ride.id}`
          : `/orders/${ride.id}`;

      const cleanPickup =
        String(ride.pickup_address || '')
          .replace(/https?:\/\/\S+/gi, '')
          .replace(/📍/g, '')
          .replace(/\|/g, ' ')
          .replace(/\s+/g, ' ')
          .trim() || 'غير محدد';

      const beneficiaryName = String(
        (ride as unknown as Record<string, unknown>)?.for_other_name ||
          (ride as unknown as Record<string, unknown>)?.beneficiary_name ||
          '',
      ).trim();

      const hasCoords = coords.lat !== null && coords.lng !== null;
      const gpsLine = hasCoords
        ? `• الموقع وقت إرسال الرسالة (GPS): https://www.google.com/maps?q=${coords.lat},${coords.lng}`
        : '• الموقع وقت إرسال الرسالة (GPS): لم يُمنح إذن الموقع حالياً';

      const message = [
        `تفاصيل رحلتي على Wasalny-Now`,
        `────────────────────`,
        `• كود الرحلة: ${ride.tracking_code}`,
        `• القرية: ${ride.village_name || 'غير محدد'}`,
        `• من: ${cleanPickup}`,
        ride.pickup_landmark ? `• علامة اللقاء: ${ride.pickup_landmark}` : null,
        `• إلى: ${ride.dropoff_address}`,
        beneficiaryName ? `• المستفيد / الراكب: ${beneficiaryName}` : null,
        `• السعر المتفق عليه: ${agreedPrice} جنيه`,
        `• السائق: ${driverProfile?.full_name || 'سائق المنصة'}`,
        driverPhone ? `• تليفون السائق: ${driverPhone}` : null,
        driverProfile?.vehicle_type
          ? `• المركبة: ${driverProfile.vehicle_type}`
          : null,
        gpsLine,
        `• رابط متابعة حالة الرحلة: ${orderUrl}`,
        `────────────────────`,
        `ملاحظة: الموقع المرفق هو موقع وقت إرسال الرسالة فقط؛ ويمكنكم فتح رابط المتابعة للاطلاع على حالة الرحلة داخل الموقع.`,
      ]
        .filter(Boolean)
        .join('\n');

      if (typeof window !== 'undefined') {
        window.open(
          `https://wa.me/?text=${encodeURIComponent(message)}`,
          '_blank',
          'noopener,noreferrer',
        );
      }

      showFloatingToast(
        hasCoords
          ? 'تم تجهيز رسالة المشاركة مع الموقع الحالي.'
          : 'تم تجهيز الرسالة بدون موقع GPS؛ يمكنك فتح واتساب.',
        'info',
      );
    } catch {
      showFloatingToast('تعذر تجهيز رسالة المشاركة؛ حاول مرة أخرى.', 'error');
    } finally {
      setSharingFamily(false);
    }
  }
  // ===
  // ===
  // ===
  // ===
  // ===
  function handleCompleteSubmit() {
    setPinError(null);

    if (ride.ride_type === 'parcel' || ride.ride_type === 'home_orders') {
      const isHome = ride.ride_type === 'home_orders';
      const cleanedPin = pinInput.trim();
      if (!cleanedPin || cleanedPin.length !== 4) {
        setPinError(
          isHome
            ? 'أدخل كود التسليم المكون من 4 أرقام لتأكيد تسليم طلبات البيت.'
            : 'أدخل كود التسليم المكون من 4 أرقام لتأكيد تسليم الأمانة.',
        );
        return;
      }
      if (
        ride.delivery_pin &&
        cleanedPin !== String(ride.delivery_pin).trim()
      ) {
        setPinError(
          isHome
            ? 'كود الأمان غير مطابق للكود الصحيح لطلبات البيت.'
            : 'كود الأمان غير مطابق للكود الصحيح للأمانة.',
        );
        return;
      }
      onCompleteRide(cleanedPin);
      return;
    }
    onCompleteRide();
  }
  // =================================
  // =================================
  // =================================
  // =================================
  // =================================
  // =================================
  const triggeredReminderRef = useRef<string | null>(null);

  useEffect(() => {
    if (!ride?.id || !ride?.scheduled_for) return;
    if (ride.customer_tg_reminder_sent_at) return;
    if (!['open', 'accepted'].includes(String(ride.status || ''))) return;
    if (triggeredReminderRef.current === ride.id) return;

    const scheduledMs = new Date(String(ride.scheduled_for)).getTime();
    if (Number.isNaN(scheduledMs)) return;

    const diffMinutes = (scheduledMs - Date.now()) / (1000 * 60);
    if (diffMinutes > 60 || diffMinutes < -15) return;

    triggeredReminderRef.current = ride.id;

    fetch('/api/notify-reminder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rideId: ride.id }),
    }).catch(() => {});
  }, [
    ride?.id,
    ride?.scheduled_for,
    ride?.status,
    ride?.customer_tg_reminder_sent_at,
  ]);
  // =================================
  // =================================
  // =================================
  // =================================
  // =================================
  // =================================
  // =================================
  // =================================
  // =================================
  // =================================
  return (
    <div className='space-y-5 text-xs sm:text-sm'>
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}

      {/* شريط مراحل الرحلة */}
      <div className='rounded-3xl glass-panel p-4 sm:p-5 border border-emerald-400/25 space-y-3.5'>
        {/* بانر إعلانات ورعاة حالة الرحلة المباشرة */}
        <UnifiedAdBanner placement='trip_completed' maxItems={10} />
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        <div className='flex flex-wrap items-center justify-between gap-2 mt-10'>
          <span className='inline-flex items-center gap-2 font-extrabold text-sm sm:text-base text-white'>
            <span>حالة الرحلة المباشرة</span>
            <span
              aria-hidden='true'
              className='h-4 w-4 rounded-full border-2 border-emerald-400/30 border-t-emerald-400 animate-spin'
            />
          </span>

          <span
            dir='ltr'
            className='px-3 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 text-xs font-black uppercase'
          >
            {ride.status} • {ride.tracking_code}
          </span>
        </div>
        {/* ========== */}

        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        <div className='space-y-2'>
          {/* رسالة الحالة الواضحة للخطوة الجارية */}
          <div className='px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-emerald-100 text-xs font-bold leading-snug'>
            {currentStepInfo.activeMessage}
          </div>

          <div className='grid grid-cols-3 gap-1.5 sm:gap-2 text-center font-bold'>
            {ACTIVE_STEPS.map((st, idx) => {
              const isCurrent = idx === currentStepIndex;
              const isDone = idx < currentStepIndex;

              return (
                <div
                  key={st.key}
                  className={`px-1.5 py-2 sm:px-2.5 sm:py-2.5 rounded-xl border transition flex flex-col items-center justify-center gap-0.5 min-w-0 ${
                    isCurrent
                      ? 'bg-emerald-600/20 border-emerald-400/80 text-emerald-100'
                      : isDone
                        ? 'bg-emerald-950/35 border-emerald-500/30 text-emerald-300/90'
                        : 'bg-slate-900/60 border-slate-800 text-slate-400'
                  }`}
                >
                  <span className='text-[11px] sm:text-xs font-extrabold leading-tight truncate w-full'>
                    {st.label}
                  </span>
                  <span className='text-[9px] sm:text-[10px] font-medium opacity-85'>
                    {isCurrent ? 'الحالية' : isDone ? 'تمت' : 'انتظار'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        {/* ================= */}
        {/* ================= */}
        {/* ================= */}
        {/* ================= */}
        {/* ================= */}
        {/* ================= */}
      </div>
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {/* ================= */}
      {viewerRole === 'customer' &&
        completionCode &&
        // ==
        // ==
        // ==
        // ==
        ['accepted', 'arrived', 'in_progress'].includes(ride?.status || '') && (
          <div className='px-3.5 py-3 sm:p-4 rounded-2xl bg-emerald-950/45 border border-emerald-400/35 flex items-center justify-between gap-2.5 sm:gap-4'>
            <div className='min-w-0 flex-1 space-y-0.5'>
              <span className='text-[10px] sm:text-[11px] font-bold text-emerald-300 block leading-tight'>
                كود إنهاء الرحلة / التسليم
              </span>
              <p className='text-[11px] sm:text-xs text-slate-200 leading-snug'>
                أعطه للسائق{' '}
                <strong className='text-emerald-200'>عند الوصول فقط</strong>؛ لا
                ينهي الرحلة بدونه.
              </p>
            </div>

            <div
              dir='ltr'
              className='shrink-0 flex items-center gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-slate-950/90 border border-emerald-400/50'
            >
              <span className='text-emerald-300 font-black text-base sm:text-xl tracking-[0.25em] sm:tracking-[0.35em] tabular-nums select-all'>
                {completionCode}
              </span>

              <button
                type='button'
                onClick={() => void handleCopyCode()}
                aria-label='نسخ الكود'
                title='نسخ الكود'
                className='p-1 -mr-1 rounded-lg text-slate-400 hover:text-emerald-300 hover:bg-slate-800/80 active:scale-90 transition cursor-pointer'
              >
                {copiedCode ? (
                  <Check className='w-3.5 h-3.5 text-emerald-400' />
                ) : (
                  <Copy className='w-3.5 h-3.5' />
                )}
              </button>
            </div>
          </div>
        )}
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
      {/* ================= */}
      {/* بطاقة بروفايل السائق (للعميل) أو بيانات العميل (للسائق) بدون تكرار */}
      {viewerRole === 'customer' && (driverProfile || ride.driver)
        ? (() => {
            const driverName =
              driverProfile?.full_name ||
              ride.driver?.profiles?.full_name ||
              'سائق المنصة';
            const vehicleType =
              driverProfile?.vehicle_type ||
              ride.driver?.vehicle_type ||
              'مركبة';
            const vehiclePlate = ride.driver?.vehicle_plate || '';
            const ratingAvg = Number(
              driverProfile?.rating_avg ?? ride.driver?.rating_avg ?? 0,
            );
            const ratingCount = Number(ride.driver?.rating_count ?? 0);
            const completedRides = Number(
              driverProfile?.completed_rides ??
                ride.driver?.completed_trips ??
                0,
            );
            const villageName = driverProfile?.village_name || '';

            const rawDriverPhone =
              driverPhone || ride.driver?.profiles?.phone || '';
            const cleanedPhone = rawDriverPhone.replace(/\D/g, '');
            const waPhone =
              driverWa ||
              (cleanedPhone
                ? cleanedPhone.startsWith('20')
                  ? cleanedPhone
                  : cleanedPhone.startsWith('0')
                    ? `2${cleanedPhone}`
                    : `20${cleanedPhone}`
                : '');
            // ====
            // ====
            // ====
            // ====
            // ====
            // ====
            return (
              <div className='rounded-2xl glass-panel p-4 sm:p-5 border border-slate-700/70 bg-slate-900/90 space-y-3'>
                <div className='space-y-1.5'>
                  <span className='text-[11px] font-bold text-sky-300 block'>
                    السائق المعتمد
                  </span>
                  <h2 className='text-base sm:text-lg font-extrabold text-white leading-snug'>
                    {driverName}
                  </h2>

                  <div className='flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]'>
                    <span className='px-2 py-0.5 rounded-lg bg-slate-800/90 border border-slate-700 text-sky-200 font-bold inline-flex items-center gap-1'>
                      <Car className='w-3 h-3 text-sky-400 shrink-0' />
                      <span>{vehicleType}</span>
                      {vehiclePlate ? (
                        <span
                          dir='ltr'
                          className='text-slate-300 font-extrabold'
                        >
                          - {vehiclePlate}
                        </span>
                      ) : null}
                    </span>

                    <span className='px-2 py-0.5 rounded-lg bg-amber-500/10 border border-amber-400/25 text-amber-200 font-bold inline-flex items-center gap-1'>
                      <Star className='w-3 h-3 text-amber-400 fill-amber-400 shrink-0' />
                      <span>
                        {ratingAvg > 0
                          ? ratingCount > 0
                            ? `${ratingAvg.toFixed(1)} (${ratingCount})`
                            : ratingAvg.toFixed(1)
                          : 'جديد'}
                      </span>
                    </span>

                    <span className='px-2 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-400/25 text-emerald-200 font-bold inline-flex items-center gap-1'>
                      <Award className='w-3 h-3 text-emerald-400 shrink-0' />
                      <span>{completedRides} رحلة</span>
                    </span>

                    {villageName ? (
                      <span className='px-2 py-0.5 rounded-lg bg-slate-800/80 border border-slate-700/80 text-slate-300 font-bold'>
                        {villageName}
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* أزرار اتصال وواتساب ونسخ */}
                <div className='flex flex-wrap items-center gap-2 pt-0.5'>
                  {rawDriverPhone ? (
                    <>
                      <a
                        href={`tel:${rawDriverPhone}`}
                        className='flex-1 sm:flex-initial justify-center px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition'
                      >
                        <PhoneCall className='w-4 h-4 shrink-0' />
                        <span>اتصال</span>
                      </a>

                      {waPhone ? (
                        <a
                          href={`https://wa.me/${waPhone}`}
                          target='_blank'
                          rel='noopener noreferrer'
                          className='flex-1 sm:flex-initial justify-center px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 transition'
                        >
                          <MessageCircle className='w-4 h-4 shrink-0' />
                          <span>واتساب</span>
                        </a>
                      ) : null}

                      {typeof handleCopy === 'function' ? (
                        <button
                          type='button'
                          onClick={() => handleCopy(rawDriverPhone)}
                          aria-label='نسخ رقم السائق'
                          title='نسخ رقم السائق'
                          className='px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition'
                        >
                          {copiedPhone ? (
                            <>
                              <Check className='w-3.5 h-3.5 text-emerald-300' />
                              <span>تم</span>
                            </>
                          ) : (
                            <Copy className='w-3.5 h-3.5' />
                          )}
                        </button>
                      ) : null}
                    </>
                  ) : (
                    <span className='text-xs text-amber-200'>
                      الرقم غير مسجل حالياً.
                    </span>
                  )}
                </div>
              </div>
            );
            // =====
            // =====
            // =====
            // =====
            // =====
            // =====
            // =====
          })()
        : null}

      {viewerRole === 'driver' ? (
        <div className='rounded-3xl glass-panel p-5 border border-emerald-400/30 space-y-3'>
          <h2 className='text-base font-extrabold text-white'>
            بيانات العميل للتواصل المباشر
          </h2>
          <p className='text-xs text-slate-200'>
            العميل:{' '}
            <strong>{customerProfile?.full_name || 'عميل المنصة'}</strong>{' '}
            {customerPhone ? (
              <span dir='ltr' className='text-emerald-300 font-bold'>
                - {customerPhone}
              </span>
            ) : null}
          </p>

          <div className='flex flex-wrap items-center gap-2'>
            {customerPhone ? (
              <>
                <a
                  href={`tel:${customerPhone}`}
                  className='px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold inline-flex items-center gap-1.5 text-xs transition'
                >
                  <PhoneCall className='w-3.5 h-3.5' />
                  <span>اتصال بالعميل</span>
                </a>
                {customerWa ? (
                  <a
                    href={`https://wa.me/${customerWa}`}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold inline-flex items-center gap-1.5 text-xs transition'
                  >
                    <MessageCircle className='w-3.5 h-3.5' />
                    <span>واتساب العميل</span>
                  </a>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      ) : null}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* تفاصيل المشوار الكاملة */}
      <div className='rounded-3xl glass-panel p-5 sm:p-6 border border-slate-400/20 space-y-4 text-xs'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div className='flex flex-wrap items-center gap-2'>
            <h3 className='text-sm sm:text-base font-extrabold text-white'>
              تفاصيل المشوار الكاملة
            </h3>
            {ride.scheduled_for ? (
              <span className='px-2.5 py-0.5 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-200 text-[11px] font-bold'>
                حجز مسبق:{' '}
                {new Date(ride.scheduled_for).toLocaleTimeString('ar-EG', {
                  hour: 'numeric',
                  minute: '2-digit',
                  hour12: true,
                })}
              </span>
            ) : null}
          </div>

          <span
            dir='ltr'
            className='text-[11px] font-bold text-slate-400 bg-slate-900/80 px-2.5 py-1 rounded-lg border border-slate-800'
          >
            {ride.tracking_code}
          </span>
        </div>

        <div className='grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-950/65 border border-slate-800/90 rounded-2xl p-4'>
          {/* نقطة البداية مع فصل العنوان التوضيحي وإخفاء رابط الخريطة الطويل */}
          {(() => {
            const rawPickup = String(ride.pickup_address || '');
            const urlMatch = rawPickup.match(/https?:\/\/\S+/i);
            const mapHref = urlMatch ? urlMatch[0] : null;
            const cleanPickupTitle =
              rawPickup
                .replace(/https?:\/\/\S+/gi, '')
                .replace(/📍/g, '')
                .replace(/\|/g, ' ')
                .replace(/\s+/g, ' ')
                .trim() || 'نقطة البداية';

            return (
              <div className='space-y-1.5'>
                <span className='text-slate-400 flex items-center gap-1.5 font-semibold'>
                  <MapPin className='w-3.5 h-3.5 text-emerald-400 shrink-0' />
                  <span>نقطة البداية</span>
                </span>
                <p className='font-bold text-white leading-relaxed'>
                  {cleanPickupTitle}
                </p>
                {mapHref ? (
                  <a
                    href={mapHref}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 hover:text-emerald-200 underline underline-offset-4 transition'
                  >
                    <span>افتح الخريطة عشان تشوف الموقع</span>
                  </a>
                ) : null}
                {ride.pickup_landmark ? (
                  <p className='text-amber-300 text-[11px] font-medium'>
                    علامة اللقاء: {ride.pickup_landmark}
                  </p>
                ) : null}
              </div>
            );
          })()}
          {/* ====================== */}
          {/* ====================== */}
          {/* ====================== */}
          {/* ====================== */}
          {/* ====================== */}
          {(ride.ride_type === 'home_orders' || ride.ride_type === 'parcel') &&
          ride.home_order_details ? (
            <div className='p-3 rounded-xl bg-slate-900/75 border border-slate-700/80 text-xs space-y-1'>
              <p className='font-bold text-slate-200'>
                {ride.ride_type === 'home_orders'
                  ? 'تفاصيل طلبات البيت:'
                  : 'تفاصيل الأمانة أو الطرد:'}
              </p>
              <p className='whitespace-pre-line text-slate-300 leading-relaxed'>
                {ride.home_order_details}
              </p>
            </div>
          ) : null}
          {/* ====================== */}
          {/* ====================== */}
          {/* ====================== */}
          {/* ====================== */}
          {/* ====================== */}
          {/* ====================== */}
          {/* ====================== */}
          <div className='space-y-1.5'>
            <span className='text-slate-400 flex items-center gap-1.5 font-semibold'>
              <Navigation className='w-3.5 h-3.5 text-sky-400 shrink-0' />
              <span>نقطة النهاية</span>
            </span>
            <p className='font-bold text-white leading-relaxed'>
              {ride.dropoff_address}
            </p>
            <p className='text-slate-400 text-[11px]'>
              القرية:{' '}
              <strong className='text-slate-200'>
                {ride.village_name || 'غير محدد'}
              </strong>{' '}
              • النوع:{' '}
              <strong className='text-slate-200'>
                {ride.ride_type === 'home_orders'
                  ? 'طلبات البيت'
                  : ride.ride_type === 'parcel'
                    ? 'أمانة'
                    : 'ركاب'}
              </strong>
            </p>
          </div>

          <div className='space-y-1'>
            <span className='text-slate-400 flex items-center gap-1.5 font-semibold'>
              <Clock className='w-3.5 h-3.5 text-amber-300 shrink-0' />
              <span>الذهاب والعودة والانتظار</span>
            </span>
            <p className='font-bold text-slate-200'>{waitText}</p>
            {ride.scheduled_for ? (
              <p className='text-[11px] text-blue-300 font-semibold'>
                ميعاد التحرك:{' '}
                {new Date(ride.scheduled_for).toLocaleTimeString('ar-EG', {
                  hour: 'numeric',
                  minute: '2-digit',
                  hour12: true,
                })}
              </p>
            ) : null}
          </div>

          <div className='space-y-1'>
            <span className='text-slate-400 flex items-center gap-1.5 font-semibold'>
              <Banknote className='w-3.5 h-3.5 text-emerald-400 shrink-0' />
              <span>السعر والفكة</span>
            </span>
            <p className='font-extrabold text-emerald-300 text-sm'>
              {agreedPrice} جنيه
            </p>
            {ride.change_note ? (
              <p className='text-slate-300 text-[11px]'>{ride.change_note}</p>
            ) : null}
          </div>
        </div>

        {(() => {
          const beneficiaryName =
            ride.for_other_name || ride.beneficiary_name || '';
          const beneficiaryPhone =
            ride.for_other_phone || ride.beneficiary_phone || '';

          if (!beneficiaryName && !beneficiaryPhone) return null;

          const rawPhone = String(beneficiaryPhone || '').trim();
          const digitsOnly = rawPhone.replace(/\D/g, '');
          const waPhone = digitsOnly
            ? digitsOnly.startsWith('20')
              ? digitsOnly
              : digitsOnly.startsWith('0')
                ? `2${digitsOnly}`
                : `20${digitsOnly}`
            : '';

          const cleanPickup =
            String(ride?.pickup_address || '')
              .replace(/https?:\/\/\S+/gi, '')
              .replace(/📍/g, '')
              .replace(/\|/g, ' ')
              .replace(/\s+/g, ' ')
              .trim() || 'نقطة البداية';

          const rideLink =
            typeof window !== 'undefined' && ride?.id
              ? `${window.location.origin}/orders/${ride.id}`
              : '';

          const beneficiaryWaMessage = [
            `مرحباً ${beneficiaryName || 'بك'}، تفاصيل رحلتك على Wasalny-Now:`,
            `• الكود: ${ride?.tracking_code || '—'}`,
            `• من: ${cleanPickup}`,
            `• إلى: ${ride?.dropoff_address || '—'}`,
            rideLink ? `• رابط متابعة الرحلة: ${rideLink}` : null,
          ]
            .filter(Boolean)
            .join('\n');

          return (
            <div className='p-3.5 rounded-2xl bg-slate-900/85 border border-slate-700/80 text-xs text-slate-200 flex flex-wrap items-center justify-between gap-2.5'>
              <span className='flex items-center gap-1.5'>
                <UserPlus className='w-4 h-4 text-emerald-400 shrink-0' />
                <span>
                  المستفيد / الراكب:{' '}
                  <strong className='text-white'>
                    {beneficiaryName || '—'}
                  </strong>{' '}
                  {rawPhone ? (
                    <span dir='ltr' className='text-emerald-300 font-bold'>
                      ({rawPhone})
                    </span>
                  ) : null}
                </span>
              </span>

              {rawPhone ? (
                <div className='flex flex-wrap items-center gap-2'>
                  <a
                    href={`tel:${rawPhone}`}
                    className='px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold transition'
                  >
                    اتصال بالمستفيد
                  </a>

                  {waPhone ? (
                    <a
                      href={`https://wa.me/${waPhone}?text=${encodeURIComponent(beneficiaryWaMessage)}`}
                      target='_blank'
                      rel='noopener noreferrer'
                      className='px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition'
                    >
                      واتساب المستفيد
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })()}
        {/* =================== */}
        {/* =================== */}
        {/* =================== */}
        {/* =================== */}
        {/* =================== */}
        {/* =================== */}
        {/* =================== */}

        {/* {viewerRole === 'customer' && ride.delivery_pin ? (
          <div className='p-3.5 rounded-2xl bg-emerald-950/35 border border-emerald-400/35 flex flex-wrap items-center justify-between gap-2'>
            <span className='text-emerald-200 font-bold'>
              {ride.ride_type === 'home_orders'
                ? 'كود استلام طلبات البيت (أعطه للسائق عند التسليم):'
                : ride.ride_type === 'parcel'
                  ? 'كود تسليم الأمانة (أعطه للمستلم):'
                  : 'كود تأكيد الرحلة (أعطه للسائق عند الإنهاء):'}
            </span>
            <span
              dir='ltr'
              className='px-3.5 py-1 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 font-black tracking-widest text-sm'
            >
              {ride.delivery_pin}
            </span>
          </div>
        ) : null} */}
        {/* =================== */}
        {/* =================== */}
        {/* =================== */}
        {/* =================== */}
        {/* =================== */}
      </div>
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* مشاركة مع الأهل + طوارئ SOS + الإبلاغ والإلغاء */}
      <div className='rounded-2xl glass-panel p-3 sm:p-4 border border-slate-700/70 bg-slate-900/85 space-y-2.5'>
        {/* الصف 1: المشاركة + الطوارئ */}
        <div className='space-y-1.5'>
          <div className='flex items-center gap-2'>
            <button
              type='button'
              disabled={sharingFamily}
              onClick={handleShareWithFamily}
              className='flex-1 min-w-0 justify-center px-2.5 py-2 rounded-xl bg-sky-600/15 hover:bg-sky-600/25 disabled:opacity-50 border border-sky-400/25 text-sky-200 font-bold inline-flex items-center gap-1.5 text-[11px] sm:text-xs cursor-pointer transition'
            >
              <Share2 className='w-3.5 h-3.5 shrink-0' />
              <span className='truncate'>
                {sharingFamily ? 'جاري الموقع...' : 'مشاركة مع الأهل'}
              </span>
            </button>

            <button
              type='button'
              disabled={sendingSos}
              onClick={handleSosClick}
              className='shrink-0 justify-center px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-black inline-flex items-center gap-1.5 text-[11px] sm:text-xs cursor-pointer transition'
            >
              <ShieldAlert className='w-3.5 h-3.5 shrink-0' />
              <span>{sendingSos ? 'جاري الإرسال...' : 'طوارئ SOS'}</span>
            </button>
          </div>

          <p className='text-[10px] sm:text-[11px] text-slate-400 leading-snug'>
            يرسل بيانات الرحلة ({ride?.tracking_code || '—'})
            {ride?.village_name ? ` · ${ride.village_name}` : ''} وموقعك الحالي
            عند الطلب أو الطوارئ.
          </p>
        </div>

        {/* الصف 2: الإبلاغ عن مشكلة + الإلغاء/الاعتذار */}
        <div className='flex flex-wrap items-center gap-2 pt-2 border-t border-slate-700/50'>
          <button
            type='button'
            onClick={onOpenReportModal}
            className='px-3 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/25 text-amber-200 font-bold inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs cursor-pointer transition'
          >
            <Flag className='w-3.5 h-3.5 shrink-0' />
            <span>إبلاغ عن مشكلة</span>
          </button>

          <button
            type='button'
            disabled={busyAction}
            onClick={onRequestCancelOrApologize}
            className='flex-1 min-w-[165px] px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-50 border border-rose-400/25 text-rose-200 font-extrabold inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs cursor-pointer transition'
          >
            {viewerRole === 'driver' ? (
              <>
                <AlertTriangle className='w-3.5 h-3.5 shrink-0' />
                <span>اعتذار / إلغاء بعد القبول</span>
              </>
            ) : (
              <>
                <Ban className='w-3.5 h-3.5 shrink-0' />
                <span>إلغاء الطلب بعد القبول</span>
              </>
            )}
          </button>
        </div>
      </div>
      {/* ====== */}
      {/* ====== */}
      {/* ====== */}
      {/* ====== */}
      {/* ====== */}
      {/* ====== */}
      {/* ====== */}
      {/* ====== */}
      {/* أزرار تنفيذ الرحلة للسائق */}
      {viewerRole === 'driver' ? (
        <div className='rounded-3xl glass-panel p-5 border border-emerald-400/25 space-y-4'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <h3 className='text-sm font-extrabold text-white'>
              إجراءات السائق
            </h3>
            <span className='text-[11px] text-slate-300 font-semibold'>
              الحالة الحالية:{' '}
              <strong className='text-emerald-300'>
                {ride?.status === 'arrived'
                  ? 'وصلت عند العميل'
                  : ride?.status === 'in_progress'
                    ? 'جاري التنفيذ'
                    : ride?.status === 'completed'
                      ? 'مكتملة'
                      : ride?.status === 'cancelled'
                        ? 'ملغية'
                        : 'مقبولة'}
              </strong>
            </span>
          </div>

          {/* ملخص سريع للبيانات الأساسية قبل الإنهاء */}
          <div className='grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] bg-slate-950/60 border border-slate-800/80 rounded-2xl p-3'>
            <div>
              <span className='text-slate-400 block'>كود الطلب</span>
              <span dir='ltr' className='font-extrabold text-sky-300'>
                {ride?.tracking_code || '—'}
              </span>
            </div>

            <div>
              <span className='text-slate-400 block'>الأجرة المتفق عليها</span>
              <span className='font-extrabold text-emerald-300'>
                {ride?.final_price_egp ?? ride?.offered_price_egp ?? '—'} جنيه
              </span>
            </div>

            <div>
              <span className='text-slate-400 block'>المستفيد / الراكب</span>
              <span className='font-bold text-slate-200'>
                {ride?.for_other_name ||
                  ride?.beneficiary_name ||
                  'صاحب الحساب'}
              </span>
            </div>
          </div>

          {ride.ride_type === 'parcel' || ride.ride_type === 'home_orders' ? (
            <div className='space-y-1.5'>
              <label className='text-xs text-slate-300 font-semibold block'>
                كود الأمان من 4 أرقام لتأكيد التسليم:
              </label>
              <input
                type='text'
                dir='ltr'
                maxLength={4}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder='1234'
                className='w-36 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 text-white font-black text-center tracking-widest outline-none transition'
              />
              {pinError ? (
                <p className='text-xs text-rose-300 font-medium'>{pinError}</p>
              ) : null}
            </div>
          ) : null}

          <div className='flex flex-wrap items-center gap-2.5'>
            {onMarkArrived && ride.status === 'accepted' ? (
              <button
                type='button'
                disabled={busyAction}
                onClick={onMarkArrived}
                className='px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs cursor-pointer transition'
              >
                وصلت عندك
              </button>
            ) : null}

            <button
              type='button'
              disabled={busyAction}
              onClick={handleCompleteSubmit}
              className='px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-extrabold inline-flex items-center gap-1.5 text-xs cursor-pointer transition'
            >
              <CheckCircle2 className='w-4 h-4' />
              <span>إتمام الرحلة</span>
            </button>
          </div>
        </div>
      ) : null}
      {/* ====== */}
      {/* ====== */}
      {/* ====== */}
      {/* ====== */}
      {/* ====== */}
      {/* أزرار الإلغاء / الاعتذار بعد القبول + الإبلاغ */}
      {/* <div className='flex flex-wrap items-center justify-between gap-2.5 pt-2'>
        <button
          type='button'
          onClick={onOpenReportModal}
          className='px-4 py-2.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/35 border border-amber-400/35 text-amber-200 font-bold inline-flex items-center gap-1.5 text-xs cursor-pointer transition'
        >
          <Flag className='w-3.5 h-3.5' />
          <span>إبلاغ عن مشكلة</span>
        </button>
        <button
          type='button'
          disabled={busyAction}
          onClick={onRequestCancelOrApologize}
          className='px-4 py-2.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/35 disabled:opacity-50 border border-rose-500/40 text-rose-200 font-extrabold inline-flex items-center gap-1.5 text-xs cursor-pointer transition'
        >
          {viewerRole === 'driver' ? (
            <>
              <AlertTriangle className='w-3.5 h-3.5' />
              <span>اعتذار / إلغاء بعد القبول</span>
            </>
          ) : (
            <>
              <Ban className='w-3.5 h-3.5' />
              <span>إلغاء الطلب بعد القبول</span>
            </>
          )}
        </button>
      </div> */}
      {/* ======== */}
      {/* ======== */}
      {/* ======== */}
      {/* ======== */}
      {floatingToast ? (
        <div
          key={floatingToast.id}
          role='status'
          aria-live='polite'
          className='fixed bottom-4 inset-x-3 z-50 flex justify-center pointer-events-none'
        >
          <div
            className={`pointer-events-auto max-w-md w-full px-4 py-3 rounded-2xl border shadow-xl text-xs sm:text-sm font-extrabold flex items-center justify-between gap-3 transition-all ${
              floatingToast.tone === 'success'
                ? 'bg-emerald-950/95 border-emerald-500/50 text-emerald-100'
                : floatingToast.tone === 'error'
                  ? 'bg-rose-950/95 border-rose-500/50 text-rose-100'
                  : 'bg-slate-900/95 border-sky-500/40 text-slate-100'
            }`}
          >
            <span className='leading-snug'>{floatingToast.message}</span>
            <button
              type='button'
              onClick={() => setFloatingToast(null)}
              aria-label='إغلاق التنبيه'
              className='shrink-0 rounded-lg p-1 text-current/70 hover:text-current hover:bg-white/10 cursor-pointer'
            >
              <X className='w-4 h-4' />
            </button>
          </div>
        </div>
      ) : null}
      {/* ======== */}
      {/* ======== */}
      {/* ======== */}
      {/* ======== */}
      {/* ======== */}
      {/* ======== */}
      {/* ======== */}
    </div>
    // ===========
    // ===========
    // ===========

    // ===========
    // ===========
    // ===========
    // ===========
    // ===========
  );
  // =======
  // =======
  // =======
  // =======
  // =======

  // =======
  // =======
  // =======
  // =======
  // =======
}
