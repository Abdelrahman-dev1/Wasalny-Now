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
  ChevronDown,
  ChevronUp,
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
  scheduled_for?: string | null;
  expires_at?: string | null;
  pickup_address: string;
  home_order_details?: string | null;
  pickup_landmark?: string | null;
  dropoff_address: string;
  customer_id?: string | null;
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
// ============
// ============
// ============
// ============
// ============
function ExpandableText({
  text,
  className = '',
  threshold = 72,
  expandedLabel = 'إخفاء',
  collapsedLabel = 'عرض الكل',
}: {
  text: string;
  className?: string;
  threshold?: number;
  expandedLabel?: string;
  collapsedLabel?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const normalized = String(text || '').trim();
  if (!normalized) return null;

  const isLong = normalized.length > threshold;

  return (
    <div className='min-w-0 space-y-1'>
      <p
        className={`break-words leading-snug ${
          isLong && !expanded ? 'line-clamp-2' : ''
        } ${className}`}
      >
        {normalized}
      </p>
      {isLong ? (
        <button
          type='button'
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className='inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-bold text-sky-300 transition hover:bg-slate-800 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60'
        >
          {expanded ? (
            <>
              <ChevronUp className='h-3 w-3 shrink-0' />
              <span>{expandedLabel}</span>
            </>
          ) : (
            <>
              <ChevronDown className='h-3 w-3 shrink-0' />
              <span>{collapsedLabel}</span>
            </>
          )}
        </button>
      ) : null}
    </div>
  );
}
// ============
// ============
// ============
// ============
// ============
// ============
// ============
// ============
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
          {/* <UnifiedAdBanner placement='searching_driver' maxItems={10} /> */}
          {/* ========== */}
          {/* ========== */}
          <div className='mt-2 flex w-full max-w-full min-w-0 items-center justify-between gap-2'>
            <div className='flex min-w-0 flex-1 items-center gap-1.5'>
              <span className='h-2 w-2 shrink-0 rounded-full bg-amber-400 animate-pulse' />
              <h2 className='min-w-0 truncate text-xs font-extrabold leading-snug text-white sm:text-sm'>
                {ride.scheduled_for
                  ? 'حجز مسبق — جاري البحث عن سائق'
                  : 'جاري البحث عن سائق في القرية'}
              </h2>

              <svg
                className='h-3.5 w-3.5 shrink-0 animate-spin text-emerald-300 [animation-duration:1.8s] sm:h-4 sm:w-4'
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

            <span
              dir='ltr'
              className='shrink-0 rounded-md border border-sky-400/25 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-200 tabular-nums sm:px-2 sm:py-1 sm:text-xs'
            >
              {ride.tracking_code}
            </span>
          </div>
          {/* ======== */}
          {/* ======== */}
          {/* ======== */}
          {/* ======== */}
          {/* ======== */}
          {(() => {
            const customerId = (ride as { customer_id?: string | null })
              .customer_id;
            return customerId ? (
              <TelegramConnectBanner userId={customerId} compact />
            ) : null;
          })()}
        </div>
        {/* ==================== */}
        {/* ==================== */}
        {/* ==================== */}
        {/* ==================== */}

        <p className='text-[11px] sm:text-xs leading-relaxed text-slate-400'>
          <span className='font-semibold text-emerald-300/90'>
            طلبك متاح للسائقين الآن؛
          </span>{' '}
          يمكنك انتظار العروض، أو التفاوض على السعر، أو{' '}
          <span className='font-medium text-slate-200'>زيادة المقترح</span>{' '}
          لتسريع القبول.
        </p>
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* موعد الحجز المسبق + تفاصيل طلبات البيت / الأمانة (مضغوطين في صف واحد) */}
        {(() => {
          const hasScheduled = Boolean(ride.scheduled_for);
          const hasOrderDetails =
            (ride.ride_type === 'home_orders' || ride.ride_type === 'parcel') &&
            Boolean(ride.home_order_details);

          if (!hasScheduled && !hasOrderDetails) return null;

          const bothExist = hasScheduled && hasOrderDetails;

          return (
            <div
              className={`grid w-full max-w-full min-w-0 gap-1.5 text-[11px] sm:gap-2 sm:text-xs ${
                bothExist ? 'grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {hasScheduled ? (
                <div className='min-w-0 flex flex-col justify-center gap-0.5 rounded-xl border border-blue-400/25 bg-blue-950/35 px-2.5 py-2 text-blue-100'>
                  <div className='flex flex-wrap items-center gap-x-1.5 gap-y-0.5'>
                    <span className='inline-flex items-center gap-1 text-[10px] font-semibold text-blue-200 sm:text-[11px]'>
                      <Clock className='h-3 w-3 shrink-0 text-blue-300' />
                      <span>التحرك:</span>
                    </span>
                    <span className='text-[11px] font-extrabold text-white tabular-nums sm:text-xs'>
                      {new Date(ride.scheduled_for!).toLocaleTimeString(
                        'ar-EG',
                        {
                          hour: 'numeric',
                          minute: '2-digit',
                          hour12: true,
                        },
                      )}
                    </span>
                  </div>

                  {ride.expires_at ? (

                    <span className='text-[10px] text-amber-300/95 tabular-nums'>
                      ينتهي:{' '}
                      <strong className='font-bold'>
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

              {hasOrderDetails ? (
                <div className='min-w-0 space-y-1 rounded-xl border border-slate-700/80 bg-slate-900/75 px-2.5 py-2'>
                  <p className='text-[10px] font-bold text-slate-200 sm:text-[11px]'>
                    {ride.ride_type === 'home_orders'
                      ? 'طلبات البيت:'
                      : 'تفاصيل الأمانة:'}
                  </p>
                  <ExpandableText
                    text={String(ride.home_order_details || '')}
                    threshold={bothExist ? 38 : 68}
                    className='whitespace-pre-line text-[10.5px] text-slate-300 sm:text-xs'
                  />
                </div>
              ) : null}
            </div>
          );
        })()}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* ========== */}
        {/* شبكة تفاصيل المشوار */}
        <div className='grid w-full max-w-full min-w-0 grid-cols-2 gap-1.5 sm:gap-2 text-[11px] sm:text-xs'>
          {/* نقطة البداية */}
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
              <div className='min-w-0 space-y-1 rounded-xl border border-slate-800/80 bg-slate-950/70 p-2 sm:p-2.5'>
                <div className='flex items-center justify-between gap-1'>
                  <span className='inline-flex min-w-0 items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-400'>
                    <MapPin className='h-3 w-3 shrink-0 text-emerald-400' />
                    <span className='truncate'>البداية</span>
                  </span>

                  {mapHref ? (
                    <a
                      href={mapHref}
                      target='_blank'
                      rel='noopener noreferrer'
                      className='inline-flex shrink-0 items-center rounded-md border border-emerald-400/30 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold text-emerald-300 transition hover:bg-emerald-500/20 active:scale-95'
                    >
                      خريطة
                    </a>
                  ) : null}
                </div>

                <ExpandableText
                  text={titleText}
                  threshold={42}
                  className='text-[11px] sm:text-xs font-bold text-slate-100'
                />

                {ride.pickup_landmark ? (
                  <ExpandableText
                    text={`علامة: ${ride.pickup_landmark}`}
                    threshold={38}
                    className='text-[10px] text-amber-300/90'
                  />
                ) : null}
              </div>
            );
          })()}

          {/* نقطة النهاية */}
          <div className='min-w-0 space-y-1 rounded-xl border border-slate-800/80 bg-slate-950/70 p-2 sm:p-2.5'>
            <span className='inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-400'>
              <Navigation className='h-3 w-3 shrink-0 text-sky-400' />
              <span className='truncate'>النهاية</span>
            </span>

            <ExpandableText
              text={ride.dropoff_address || ''}
              threshold={42}
              className='text-[11px] sm:text-xs font-bold text-slate-100'
            />

            <p className='break-words text-[10px] text-slate-400 leading-snug'>
              {ride.village_name || 'غير محدد'} •{' '}
              <span className='font-semibold text-slate-200'>
                {ride.ride_type === 'home_orders'
                  ? 'طلبات البيت'
                  : ride.ride_type === 'parcel'
                    ? 'أمانة'
                    : 'ركاب'}
              </span>
            </p>
          </div>

          {/* نظام الرحلة والانتظار */}
          <div className='min-w-0 space-y-1 rounded-xl border border-slate-800/80 bg-slate-950/70 p-2 sm:p-2.5'>
            <span className='inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-400'>
              <Clock className='h-3 w-3 shrink-0 text-amber-300' />
              <span className='truncate'>الانتظار</span>
            </span>
            <ExpandableText
              text={waitText || ''}
              threshold={40}
              className='text-[10px] sm:text-[11px] font-semibold text-slate-200 tabular-nums'
            />
          </div>

          {/* السعر المقترح والفكة */}
          <div className='min-w-0 space-y-1 rounded-xl border border-slate-800/80 bg-slate-950/70 p-2 sm:p-2.5'>
            <span className='inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-400'>
              <Banknote className='h-3 w-3 shrink-0 text-emerald-400' />
              <span className='truncate'>السعر</span>
            </span>
            <p className='text-xs sm:text-sm font-extrabold text-emerald-300 tabular-nums'>
              {ride.offered_price_egp} جنيه
            </p>
            {ride.change_note ? (
              <ExpandableText
                text={ride.change_note}
                threshold={36}
                className='text-[10px] text-slate-300'
              />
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
            <div className='w-full max-w-full min-w-0 space-y-2 rounded-xl border border-slate-700/80 bg-slate-900/90 p-3'>
              <div className='flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between'>
                <div className='flex min-w-0 flex-1 items-start gap-2'>
                  <div className='mt-0.5 shrink-0 rounded-lg border border-blue-400/25 bg-blue-500/15 p-1.5 text-blue-300'>
                    <UserPlus className='h-3.5 w-3.5' />
                  </div>

                  <div className='min-w-0 flex-1 space-y-1 text-xs'>
                    <span className='block text-[10px] font-bold text-emerald-300'>
                      طلب نيابة عن شخص آخر
                    </span>
                    <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                      <strong className='min-w-0 break-words text-xs font-extrabold text-white sm:text-sm'>
                        {benName || '—'}
                      </strong>
                      {rawPhone ? (
                        <span
                          dir='ltr'
                          className='rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-emerald-300 tabular-nums'
                        >
                          {rawPhone}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {rawPhone ? (
                  <div className='flex shrink-0 items-center gap-1.5'>
                    <a
                      href={`tel:${rawPhone}`}
                      className='inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-extrabold text-white transition hover:bg-blue-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300'
                    >
                      <Phone className='h-3.5 w-3.5 shrink-0' />
                      <span>اتصال</span>
                    </a>

                    {waPhone ? (
                      <a
                        href={`https://wa.me/${waPhone}?text=${encodeURIComponent(benWaMessage)}`}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-extrabold text-white transition hover:bg-emerald-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300'
                      >
                        <MessageCircle className='h-3.5 w-3.5 shrink-0' />
                        <span>واتساب</span>
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {rawPhone && waPhone ? (
                <p className='border-t border-slate-800/90 pt-2 text-[10px] leading-snug text-slate-400 sm:text-[11px]'>
                  عبر <strong className='text-emerald-300'>واتساب</strong> تقدر
                  تبعت للمستفيد تفاصيل الرحلة ورابط المتابعة المباشر.
                </p>
              ) : null}
            </div>
          );
        })()}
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

          {/* <button
            type='button'
            disabled={busyAction}
            onClick={() => void onCancelBeforeAccept()}
            className='px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-50 border border-rose-400/30 text-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition'
          >
            <Ban className='w-3.5 h-3.5' />
            <span>إلغاء الطلب</span>
          </button> */}
        </div>
      </div>
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* عروض التفاوض والفصال */}
      <div className='w-full max-w-full min-w-0 space-y-3 rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 sm:p-4'>
        <div className='flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2'>
          <h3 className='text-xs sm:text-sm font-extrabold text-white tabular-nums'>
            عروض التفاوض والفصال الواردة ({visibleOffers.length})
          </h3>
        </div>

        {visibleOffers.length === 0 ? (
          <p className='py-2 text-xs text-slate-400'>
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
                  className='w-full max-w-full min-w-0 space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-xs'
                >
                  <div className='flex flex-wrap items-start justify-between gap-2'>
                    <div className='min-w-0 flex-1 space-y-0.5'>
                      <p className='break-words text-xs sm:text-sm font-extrabold text-white tabular-nums'>
                        {driverName} •{' '}
                        <span className='text-amber-300'>
                          {offer.proposed_price_egp} جنيه
                        </span>
                      </p>
                      <p className='break-words text-[10px] sm:text-[11px] text-slate-400 tabular-nums'>
                        {vehicle} • التقييم: {rating} ★ • الرحلات: {completed}
                      </p>
                    </div>

                    {offer.counter_price_egp ? (
                      <span className='shrink-0 rounded-lg border border-purple-400/30 bg-purple-500/15 px-2 py-1 text-[10px] sm:text-[11px] font-bold text-purple-200 tabular-nums'>
                        فصالك: {offer.counter_price_egp} ج
                      </span>
                    ) : null}
                  </div>

                  {offer.status === 'superseded' ? (
                    <div className='break-words rounded-lg border border-amber-400/30 bg-amber-950/30 p-2 text-[11px] font-bold text-amber-200 tabular-nums'>
                      قام السائق بسحب عرضه ({offer.proposed_price_egp} جنيه).
                    </div>
                  ) : null}

                  {offer.status === 'pending' &&
                  offer.last_actor === 'driver' &&
                  !offer.counter_price_egp ? (
                    <div className='break-words rounded-lg border border-rose-400/25 bg-rose-950/25 p-2 text-[11px] font-semibold leading-snug text-rose-200 tabular-nums'>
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
                          className='inline-flex cursor-pointer items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] sm:text-xs font-bold text-white transition hover:bg-emerald-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 disabled:opacity-50'
                        >
                          <Check className='h-3.5 w-3.5 shrink-0' />
                          <span>قبول العرض</span>
                        </button>

                        <button
                          type='button'
                          disabled={busyAction}
                          onClick={() => void onRejectOffer(offer)}
                          className='inline-flex cursor-pointer items-center gap-1 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 py-1.5 text-[11px] sm:text-xs font-bold text-rose-200 transition hover:bg-rose-500/25 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 disabled:opacity-50'
                        >
                          <X className='h-3.5 w-3.5 shrink-0' />
                          <span>رفض العرض</span>
                        </button>
                      </div>

                      <div className='flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-2'>
                        <input
                          type='number'
                          inputMode='numeric'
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
                          placeholder={`فصال (${minFare}-${maxFare})`}
                          className='w-32 sm:w-36 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white tabular-nums outline-none transition focus:border-sky-400'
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
                          className='inline-flex cursor-pointer items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 text-[11px] sm:text-xs font-bold text-white transition hover:bg-sky-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 disabled:opacity-50'
                        >
                          <MessageSquarePlus className='h-3.5 w-3.5 shrink-0' />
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

        {/* فاصل مريح ثم بنر الإعلانات */}
        <div className='w-full max-w-full min-w-0 border-t border-slate-800/80 pt-3.5'>
          <UnifiedAdBanner placement='searching_driver' maxItems={10} />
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
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
      {/* ================ */}
    </div>
  );
}
