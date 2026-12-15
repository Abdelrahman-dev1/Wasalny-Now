'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Clock,
  MapPin,
  Navigation,
  Banknote,
  UserPlus,
  ShieldCheck,
  Check,
  X,
  MessageSquarePlus,
  PlusCircle,
  Ban,
  RefreshCw,
  MessageCircle,
  Phone,
} from 'lucide-react';
import { TelegramConnectBanner } from '../TelegramConnectBanner';
import UnifiedAdBanner from '../ads/UnifiedAdBanner';

export interface RideOfferItem {
  id: string;
  ride_id: string;
  driver_id: string;
  proposed_price_egp: number;
  counter_price_egp?: number | null;
  last_actor?: string | null;
  status: string;
  created_at: string;
  updated_at?: string | null;
  driver?: {
    id: string;
    vehicle_type: string;
    rating_avg: number;
    completed_trips?: number | null;
    profiles?: {
      full_name: string | null;
      phone: string | null;
    } | null;
  } | null;
}

export interface WaitingRideData {
  id: string;
  tracking_code: string;
  village_name?: string | null;
  ride_type: 'passenger' | 'parcel' | 'home_orders';
  beneficiary_name?: string | null;
  beneficiary_phone?: string | null;
  pickup_address: string;
  home_order_details?: string | null;
  pickup_landmark?: string | null;
  dropoff_address: string;
  offered_price_egp: number;
  round_trip_wait10?: boolean;
  wait_minutes?: number | null;
  change_note?: string | null;
  for_other_name?: string | null;
  for_other_phone?: string | null;
  delivery_pin?: string | null;
  created_at: string;
}

interface RideWaitingStageProps {
  ride: WaitingRideData;
  offers: RideOfferItem[];
  busyAction?: boolean;
  onRefreshRide?: () => Promise<void> | void;
  onAcceptOffer: (offer: RideOfferItem) => Promise<void> | void;
  onRejectOffer: (offer: RideOfferItem) => Promise<void> | void;
  onCounterOffer: (
    offer: RideOfferItem,
    counterPrice: number,
  ) => Promise<void> | void;
  onBumpPrice: (amount: number) => Promise<void> | void;
  onCancelBeforeAccept: () => Promise<void> | void;
}

const AUTO_REFRESH_SECONDS = 15;

export function RideWaitingStage({
  ride,
  offers,
  busyAction = false,
  onRefreshRide,
  onAcceptOffer,
  onRejectOffer,
  onCounterOffer,
  onBumpPrice,
  onCancelBeforeAccept,
}: RideWaitingStageProps) {
  const [counterInputs, setCounterInputs] = useState<Record<string, string>>(
    {},
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(AUTO_REFRESH_SECONDS);
  const [shouldAutoSync, setShouldAutoSync] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const visibleOffers = offers.filter((o) => o.status !== 'rejected');
  const minFare = ride.villages?.min_fare_egp ?? 5;
  const maxFare = ride.villages?.max_fare_egp ?? 1000;
  const waitText =
    (ride.wait_minutes || 0) > 0
      ? `ذهاب وعودة (انتظار ${ride.wait_minutes} دقيقة)`
      : ride.round_trip_wait10
        ? 'ذهاب وعودة / بدون انتظار'
        : 'ذهاب فقط / بدون انتظار';

  const handleRefresh = useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      if (onRefreshRide) {
        await onRefreshRide();
      }
    } finally {
      setIsRefreshing(false);
      setSecondsLeft(AUTO_REFRESH_SECONDS);
      setShouldAutoSync(false);
    }
  }, [isRefreshing, onRefreshRide]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setShouldAutoSync(true);
          return AUTO_REFRESH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!shouldAutoSync) return;
    void handleRefresh();
  }, [shouldAutoSync, handleRefresh]);

  // ===========================
  // ===========================
  // ===========================
  // ===========================
  // ===========================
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
  // ===========================
  return (
    <div className='space-y-4'>
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ملخص المشوار وحالة البحث */}
      <div className='rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5 space-y-4'>
        {/* ==================== */}
        {/* ==================== */}
        {/* ==================== */}
        {/* ==================== */}
        {/* ==================== */}
        <div className='space-y-3 pb-3 border-b border-slate-800'>
          {/* ========== */}
          {/* ========== */}
          {/* بانر إعلانات ورعاة شاشة البحث عن سائق */}
          <UnifiedAdBanner placement='searching_driver' maxItems={10} />
          {/* ========== */}
          {/* ========== */}
          <div className='flex flex-wrap items-center justify-between gap-2 mt-10'>
            <div className='flex items-center gap-2.5'>
              <span className='w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse' />
              <div className='flex items-center justify-between gap-3'>
                <h2 className='text-sm sm:text-base font-extrabold text-white leading-snug'>
                  {ride.scheduled_for
                    ? 'حجز مسبق — جاري البحث عن سائق في القرية'
                    : 'جاري البحث عن سائق في القرية'}
                </h2>

                <svg
                  className='h-5 w-5 shrink-0 text-emerald-300 animate-spin [animation-duration:1.8s]'
                  viewBox='0 0 24 24'
                  fill='none'
                  aria-hidden='true'
                >
                  <circle
                    className='opacity-25'
                    cx='12'
                    cy='12'
                    r='10'
                    stroke='currentColor'
                    strokeWidth='3'
                  />
                  <path
                    className='opacity-95'
                    fill='currentColor'
                    d='M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z'
                  />
                </svg>
              </div>
            </div>

            <div className='flex items-center gap-2'>
              <span
                dir='ltr'
                className='px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/25 text-sky-200 text-xs font-bold'
              >
                {ride.tracking_code}
              </span>
            </div>
          </div>

          {ride.customer_id ? (
            <TelegramConnectBanner userId={ride.customer_id} compact />
          ) : null}
        </div>
        {/* ==================== */}
        {/* ==================== */}
        {/* ==================== */}
        {/* ==================== */}

        <p className='text-xs text-slate-400 leading-relaxed'>
          طلبك متاح للسائقين الآن؛ يمكنك انتظار العروض، أو التفاوض على السعر، أو
          زيادة المقترح لتسريع القبول.
        </p>

        {/* عرض موعد الحجز المسبق إذا كان الطلب مجدولاً */}
        {ride.scheduled_for ? (
          <div className='p-3 rounded-xl bg-blue-950/35 border border-blue-400/25 text-xs text-blue-100 flex flex-wrap items-center justify-between gap-2'>
            <span className='font-bold text-blue-200'>
              موعد التحرك المجدول:{' '}
              <span className='text-white font-extrabold'>
                {new Date(ride.scheduled_for).toLocaleTimeString('ar-EG', {
                  hour: 'numeric',
                  minute: '2-digit',
                  hour12: true,
                })}
              </span>
            </span>
            {ride.expires_at ? (
              <span className='text-[11px] text-amber-300'>
                ينتهي تلقائياً إذا لم يُقبل:{' '}
                <strong>
                  {new Date(ride.expires_at).toLocaleTimeString('ar-EG', {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                  })}
                </strong>
              </span>
            ) : null}
          </div>
        ) : null}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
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
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* شبكة تفاصيل المشوار */}
        <div className='grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs'>
          {/* نقطة البداية مع فصل العنوان التوضيحي وإخفاء رابط الخريطة الطويل */}
          {(() => {
            const rawPickup = String(ride.pickup_address || '');
            const urlMatch = rawPickup.match(/https?:\/\/\S+/i);
            const mapHref = urlMatch ? urlMatch[0] : null;
            const cleanTextPart = rawPickup
              .replace(/https?:\/\/\S+/gi, '')
              .replace(/📍/g, '')
              .replace(/\|/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();

            const titleText = cleanTextPart || 'نقطة البداية';

            return (
              <div className='p-3 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-1.5'>
                <span className='text-slate-400 flex items-center gap-1.5'>
                  <MapPin className='w-3.5 h-3.5 text-emerald-400 shrink-0' />
                  نقطة البداية{' '}
                </span>

                <p className='font-bold text-slate-100 leading-relaxed'>
                  {titleText}
                </p>

                {mapHref ? (
                  <a
                    href={mapHref}
                    target='_blank'
                    rel='noopener noreferrer'
                    className='inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 hover:text-emerald-200 underline underline-offset-4 transition'
                  >
                    <span>افتح الخريطة عشان تعرف الموقع</span>
                  </a>
                ) : null}

                {ride.pickup_landmark ? (
                  <p className='text-amber-300/90 text-[11px]'>
                    علامة اللقاء: {ride.pickup_landmark}
                  </p>
                ) : null}
              </div>
            );
          })()}

          <div className='p-3 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-1.5'>
            <span className='text-slate-400 flex items-center gap-1.5'>
              <Navigation className='w-3.5 h-3.5 text-sky-400 shrink-0' />
              نقطة النهاية
            </span>
            <p className='font-bold text-slate-100 leading-relaxed'>
              {ride.dropoff_address}
            </p>
            <p className='text-slate-400 text-[11px]'>
              القرية:{' '}
              <span className='text-slate-200 font-semibold'>
                {ride.village_name || 'غير محدد'}
              </span>{' '}
              • النوع:{' '}
              <span className='text-slate-200 font-semibold'>
                {ride.ride_type === 'home_orders'
                  ? 'طلبات البيت'
                  : ride.ride_type === 'parcel'
                    ? 'أمانة'
                    : 'ركاب'}
              </span>
            </p>
          </div>

          <div className='p-3 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-1.5'>
            <span className='text-slate-400 flex items-center gap-1.5'>
              <Clock className='w-3.5 h-3.5 text-amber-300 shrink-0' />
              نظام الرحلة والانتظار
            </span>
            <p className='font-semibold text-slate-200'>{waitText}</p>
          </div>

          <div className='p-3 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-1.5'>
            <span className='text-slate-400 flex items-center gap-1.5'>
              <Banknote className='w-3.5 h-3.5 text-emerald-400 shrink-0' />
              السعر المقترح والفكة
            </span>
            <p className='font-extrabold text-emerald-300 text-sm'>
              {ride.offered_price_egp} جنيه
            </p>
            {ride.change_note ? (
              <p className='text-slate-400 text-[11px]'>{ride.change_note}</p>
            ) : null}
          </div>
        </div>
        {/* =============== */}
        {/* =============== */}
        {/* =============== */}
        {/* =============== */}
        {/* =============== */}
        {/* =============== */}
        {/* =============== */}
        {/* طلب نيابة عن شخص آخر */}
        {(() => {
          const benName = ride.beneficiary_name || ride.for_other_name || '';
          const benPhone = ride.beneficiary_phone || ride.for_other_phone || '';

          if (!benName && !benPhone) return null;

          const rawPhone = String(benPhone || '').trim();
          const digitsOnly = rawPhone.replace(/\D/g, '');
          const waPhone = digitsOnly
            ? digitsOnly.startsWith('20')
              ? digitsOnly
              : digitsOnly.startsWith('0')
                ? `2${digitsOnly}`
                : `20${digitsOnly}`
            : '';

          const cleanPickup =
            String(ride.pickup_address || '')
              .replace(/https?:\/\/\S+/gi, '')
              .replace(/📍/g, '')
              .replace(/\|/g, ' ')
              .replace(/\s+/g, ' ')
              .trim() || 'نقطة البداية';

          const rideLink =
            typeof window !== 'undefined' && ride.id
              ? `${window.location.origin}/orders/${ride.id}`
              : '';

          const benWaMessage = [
            `مرحباً ${benName || 'بك'}، تفاصيل رحلتك على Wasalny-Now:`,
            `• الكود: ${ride.tracking_code || '—'}`,
            `• من: ${cleanPickup}`,
            `• إلى: ${ride.dropoff_address || '—'}`,
            rideLink ? `• رابط متابعة الرحلة: ${rideLink}` : null,
          ]
            .filter(Boolean)
            .join('\n');

          return (
            <div className='p-4 rounded-2xl bg-slate-900/90 border border-slate-700/80 space-y-3'>
              <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-3'>
                <div className='flex items-start gap-2.5'>
                  <div className='p-2 rounded-xl bg-blue-500/15 border border-blue-400/25 text-blue-300 shrink-0 mt-0.5'>
                    <UserPlus className='w-4 h-4' />
                  </div>

                  <div className='space-y-1 text-xs'>
                    <span className='block text-[11px] font-bold text-emerald-300'>
                      طلب نيابة عن شخص آخر
                    </span>
                    <div className='flex flex-wrap items-center gap-2'>
                      <strong className='text-sm font-extrabold text-white'>
                        {benName || '—'}
                      </strong>
                      {rawPhone ? (
                        <span
                          dir='ltr'
                          className='px-2 py-0.5 rounded-lg bg-slate-800 border border-slate-700 text-emerald-300 font-bold text-[11px]'
                        >
                          {rawPhone}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {rawPhone ? (
                  <div className='flex flex-wrap items-center gap-2 shrink-0'>
                    <a
                      href={`tel:${rawPhone}`}
                      className='px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition'
                    >
                      <Phone className='w-3.5 h-3.5' />
                      <span>اتصال</span>
                    </a>

                    {waPhone ? (
                      <a
                        href={`https://wa.me/${waPhone}?text=${encodeURIComponent(benWaMessage)}`}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition'
                      >
                        <MessageCircle className='w-3.5 h-3.5' />
                        <span>واتساب</span>
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {rawPhone && waPhone ? (
                <p className='pt-2.5 border-t border-slate-800/90 text-[11px] text-slate-400 leading-relaxed'>
                  عبر زر <strong className='text-emerald-300'>واتساب</strong>{' '}
                  تقدر تبعت للمستفيد تفاصيل الرحلة المختصرة ورابط الصفحة عشان
                  يدخل يتابع المشوار بنفسه.
                </p>
              ) : null}
            </div>
          );
        })()}
        {/* =============== */}
        {/* =============== */}
        {/* =============== */}
        {/* =============== */}
        {/* =============== */}

        {/* كود أمان الأمانة / التسليم */}
        {/* {ride.delivery_pin ? (
          <div className='p-3 rounded-xl bg-emerald-950/25 border border-emerald-400/25 text-xs flex items-center justify-between gap-2'>
            <span className='text-emerald-200 flex items-center gap-1.5 font-semibold'>
              <ShieldCheck className='w-4 h-4 text-emerald-400 shrink-0' />
              {ride.ride_type === 'home_orders'
                ? 'كود استلام طلبات البيت:'
                : ride.ride_type === 'parcel'
                  ? 'كود أمان تسليم الأمانة:'
                  : 'كود تأكيد الرحلة:'}
            </span>
            <span
              dir='ltr'
              className='px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-200 font-extrabold text-sm tracking-widest'
            >
              {ride.delivery_pin}
            </span>
          </div>
        ) : null} */}
        {/* =============== */}
        {/* =============== */}
        {/* =============== */}
        {/* =============== */}
        {/* =============== */}
        {/* =============== */}

        {/* أزرار رفع السعر وإلغاء الطلب */}
        <div className='flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800'>
          <div className='flex flex-wrap items-center gap-2'>
            <button
              type='button'
              disabled={busyAction}
              onClick={() => void onBumpPrice(5)}
              className='px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-50 border border-emerald-400/30 text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition'
            >
              <PlusCircle className='w-3.5 h-3.5' />
              <span>رفع السعر +5 جنيه</span>
            </button>

            <button
              type='button'
              disabled={busyAction}
              onClick={() => void onBumpPrice(10)}
              className='px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-50 border border-sky-400/30 text-sky-200 text-xs font-bold cursor-pointer transition'
            >
              +10 جنيه
            </button>
          </div>

          <button
            type='button'
            disabled={busyAction}
            onClick={() => void onCancelBeforeAccept()}
            className='px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-50 border border-rose-400/30 text-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition'
          >
            <Ban className='w-3.5 h-3.5' />
            <span>إلغاء الطلب</span>
          </button>
        </div>
      </div>
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}

      {/* عروض التفاوض والفصال */}
      <div className='rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5 space-y-3.5'>
        <div className='flex items-center justify-between'>
          <h3 className='text-sm font-extrabold text-white'>
            عروض التفاوض والفصال الواردة ({visibleOffers.length})
          </h3>
        </div>

        {visibleOffers.length === 0 ? (
          <p className='text-xs text-slate-400 py-2'>
            لا توجد عروض تفاوض حالياً؛ ستظهر هنا عروض السائقين لتقبل أو ترفض أو
            تفاصل بسعر مناسب.
          </p>
        ) : (
          <div className='space-y-2.5'>
            {visibleOffers.map((offer) => {
              const driverName =
                offer.driver?.profiles?.full_name || 'سائق المنصة';
              const vehicle = offer.driver?.vehicle_type || 'مركبة';
              const rating = Number(offer.driver?.rating_avg || 5).toFixed(1);
              const completed = Number(
                offer.driver?.completed_rides ??
                  offer.driver?.completed_trips ??
                  0,
              );

              const currentCounterVal =
                counterInputs[offer.id] ??
                (offer.counter_price_egp
                  ? String(offer.counter_price_egp)
                  : '');

              return (
                <div
                  key={offer.id}
                  className='p-3.5 rounded-xl bg-slate-950/75 border border-slate-800 space-y-3 text-xs'
                >
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <div className='space-y-0.5'>
                      <p className='text-sm font-extrabold text-white'>
                        {driverName} •{' '}
                        <span className='text-amber-300'>
                          {offer.proposed_price_egp} جنيه
                        </span>
                      </p>
                      <p className='text-slate-400 text-[11px]'>
                        {vehicle} • التقييم: {rating} ★ • الرحلات المكتملة:{' '}
                        {completed}
                      </p>
                    </div>

                    {offer.counter_price_egp ? (
                      <span className='px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-400/30 text-purple-200 font-bold text-[11px]'>
                        فصالك الحالي: {offer.counter_price_egp} ج
                      </span>
                    ) : null}
                  </div>

                  {offer.status === 'superseded' ? (
                    <div className='p-2.5 rounded-lg bg-amber-950/30 border border-amber-400/30 text-amber-200 text-xs font-bold'>
                      قام السائق بسحب عرضه ({offer.proposed_price_egp} جنيه).
                    </div>
                  ) : null}

                  {offer.status === 'pending' &&
                  offer.last_actor === 'driver' &&
                  !offer.counter_price_egp ? (
                    <div className='p-2.5 rounded-lg bg-rose-950/25 border border-rose-400/25 text-rose-200 text-xs font-semibold'>
                      السائق رفض سعر الفصال السابق ومازال عرضه (
                      {offer.proposed_price_egp} جنيه) متاحاً للقبول أو التفاوض
                      من جديد.
                    </div>
                  ) : null}

                  {offer.status === 'pending' ? (
                    <>
                      <div className='flex flex-wrap items-center gap-2'>
                        <button
                          type='button'
                          disabled={busyAction}
                          onClick={() => void onAcceptOffer(offer)}
                          className='px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold inline-flex items-center gap-1 cursor-pointer transition'
                        >
                          <Check className='w-3.5 h-3.5' />
                          <span>قبول العرض</span>
                        </button>

                        <button
                          type='button'
                          disabled={busyAction}
                          onClick={() => void onRejectOffer(offer)}
                          className='px-3.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-50 border border-rose-400/30 text-rose-200 font-bold inline-flex items-center gap-1 cursor-pointer transition'
                        >
                          <X className='w-3.5 h-3.5' />
                          <span>رفض العرض</span>
                        </button>
                      </div>

                      <div className='flex flex-wrap items-center gap-2 pt-2.5 border-t border-slate-800/80'>
                        <input
                          type='number'
                          min={minFare}
                          max={maxFare}
                          value={currentCounterVal}
                          onChange={(e) => {
                            setLocalError(null);
                            setCounterInputs((prev) => ({
                              ...prev,
                              [offer.id]: e.target.value,
                            }));
                          }}
                          placeholder={`سعر الفصال (${minFare}-${maxFare})`}
                          className='w-40 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-sky-400 text-white font-bold outline-none transition'
                        />
                        <button
                          type='button'
                          disabled={busyAction}
                          onClick={() => {
                            const parsed = Number(currentCounterVal);
                            if (
                              !currentCounterVal ||
                              Number.isNaN(parsed) ||
                              !Number.isFinite(parsed) ||
                              parsed <= 0
                            ) {
                              setLocalError('يرجى إدخال سعر صحيح للفصال.');
                              return;
                            }

                            const roundedFare = Math.round(parsed);
                            if (
                              roundedFare < minFare ||
                              roundedFare > maxFare
                            ) {
                              setLocalError(
                                `سعر الفصال يجب أن يكون ضمن حدود القرية (${minFare} ج إلى ${maxFare} ج).`,
                              );
                              return;
                            }

                            setLocalError(null);
                            void onCounterOffer(offer, roundedFare);
                          }}
                          className='px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold inline-flex items-center gap-1 cursor-pointer transition'
                        >
                          <MessageSquarePlus className='w-3.5 h-3.5' />
                          <span>إرسال فصال</span>
                        </button>
                      </div>
                    </>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
