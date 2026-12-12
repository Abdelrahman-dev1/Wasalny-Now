'use client';

import { useState } from 'react';
import {
  MapPin,
  Navigation,
  Clock,
  Banknote,
  UserPlus,
  ShieldAlert,
  CheckCircle2,
  Send,
  XCircle,
} from 'lucide-react';
import type { RideOfferItem } from './RideWaitingStage';

export interface CustomerTrustSummary {
  completed_rides: number;
  cancelled_rides: number;
  reports_count: number;
  is_banned?: boolean;
}

export interface DriverRideViewData {
  id: string;
  tracking_code: string;
  village_name?: string | null;
  ride_type: 'passenger' | 'parcel' | 'home_orders';
  home_order_details?: string | null;
  pickup_address: string;
  pickup_landmark?: string | null;
  dropoff_address: string;
  offered_price_egp: number;
  round_trip_wait10?: boolean;
  wait_minutes?: number | null;
  change_note?: string | null;
  for_other_name?: string | null;
  for_other_phone?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
}

interface DriverResponseStageProps {
  ride: DriverRideViewData;
  trustSummary?: CustomerTrustSummary | null;
  myOffer?: RideOfferItem | null;
  busyAction?: boolean;
  onDirectAccept: () => Promise<void> | void;
  onSendOffer: (proposedPrice: number) => Promise<void> | void;
  onAcceptCustomerCounter: (offer: RideOfferItem) => Promise<void> | void;
  onDismiss: () => void;
}

export function DriverResponseStage({
  ride,
  trustSummary,
  myOffer,
  busyAction = false,
  onDirectAccept,
  onSendOffer,
  onAcceptCustomerCounter,
  onDismiss,
}: DriverResponseStageProps) {
  const [offerPrice, setOfferPrice] = useState<string>(
    String(ride.offered_price_egp),
  );

  const waitText =
    (ride.wait_minutes || 0) > 0
      ? `ذهاب وعودة (انتظار ${ride.wait_minutes} دقيقة)`
      : ride.round_trip_wait10
        ? 'ذهاب وعودة (انتظار 10 دقائق)'
        : 'ذهاب فقط / بدون انتظار';

  const hasCustomerCounter =
    Boolean(myOffer?.counter_price_egp) &&
    myOffer?.last_actor === 'customer' &&
    myOffer?.status !== 'rejected';

  return (
    <div className='rounded-3xl glass-panel p-5 sm:p-6 border border-emerald-400/25 space-y-5 text-xs sm:text-sm'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div>
          <span
            dir='ltr'
            className='text-xs font-extrabold text-emerald-300 block'
          >
            {ride.tracking_code} • {ride.village_name || 'القرية'}
          </span>
          <h2 className='text-lg font-extrabold text-white mt-0.5'>
            تفاصيل الطلب المتاح (
            {ride.ride_type === 'home_orders'
              ? 'طلبات البيت'
              : ride.ride_type === 'parcel'
                ? 'أمانة'
                : 'ركاب'}
            )
          </h2>
        </div>

        <span className='px-3.5 py-1.5 rounded-2xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 font-black text-sm'>
          {ride.offered_price_egp} جنيه
        </span>
      </div>

      {/* تفاصيل المشوار الكاملة */}
      <div className='grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-950/60 border border-slate-800 rounded-2xl p-4 text-xs'>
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

        <div className='space-y-1'>
          <span className='text-slate-400 flex items-center gap-1'>
            <MapPin className='w-3.5 h-3.5 text-emerald-400' /> نقطة
            البداية{' '}
          </span>
          <p className='font-bold text-white'>{ride.pickup_address}</p>
          {ride.pickup_landmark ? (
            <p className='text-amber-300 text-[11px]'>
              علامة اللقاء: {ride.pickup_landmark}
            </p>
          ) : null}
        </div>

        <div className='space-y-1'>
          <span className='text-slate-400 flex items-center gap-1'>
            <Navigation className='w-3.5 h-3.5 text-blue-400' /> نقطة النهاية
          </span>
          <p className='font-bold text-white'>{ride.dropoff_address}</p>
        </div>

        <div className='space-y-1'>
          <span className='text-slate-400 flex items-center gap-1'>
            <Clock className='w-3.5 h-3.5 text-amber-300' /> الذهاب والعودة
            والانتظار
          </span>
          <p className='font-bold text-slate-200'>{waitText}</p>
        </div>

        <div className='space-y-1'>
          <span className='text-slate-400 flex items-center gap-1'>
            <Banknote className='w-3.5 h-3.5 text-emerald-400' /> الفكة المسبقة
          </span>
          <p className='font-bold text-slate-200'>
            {ride.change_note || 'غير محدد'}
          </p>
        </div>
      </div>

      {ride.for_other_name || ride.for_other_phone ? (
        <div className='p-3.5 rounded-2xl bg-purple-950/30 border border-purple-400/30 text-xs text-purple-200 flex items-center gap-2'>
          <UserPlus className='w-4 h-4 text-purple-300 shrink-0' />
          <span>
            المستفيد / الراكب الفعلي:{' '}
            <strong>{ride.for_other_name || '—'}</strong>{' '}
            {ride.for_other_phone ? (
              <span dir='ltr'>({ride.for_other_phone})</span>
            ) : null}
          </span>
        </div>
      ) : null}

      {/* سجل ثقة العميل قبل قبول السائق */}
      {trustSummary ? (
        <div className='rounded-2xl bg-slate-900/75 border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs'>
          <div className='space-y-0.5'>
            <p className='font-extrabold text-white'>
              سجل العميل: {ride.customer_name || 'عميل المنصة'}
            </p>
            <p className='text-slate-300'>
              رحلات مكتملة:{' '}
              <strong className='text-emerald-300'>
                {trustSummary.completed_rides}
              </strong>{' '}
              • إلغاءات بعد القبول:{' '}
              <strong
                className={
                  trustSummary.cancelled_rides > 1
                    ? 'text-rose-300'
                    : 'text-slate-200'
                }
              >
                {trustSummary.cancelled_rides}
              </strong>{' '}
              • بلاغات:{' '}
              <strong className='text-amber-300'>
                {trustSummary.reports_count}
              </strong>
            </p>
          </div>

          {trustSummary.cancelled_rides > 1 ||
          trustSummary.reports_count > 0 ? (
            <span className='px-2.5 py-1 rounded-xl bg-amber-500/20 border border-amber-400/35 text-amber-200 font-bold inline-flex items-center gap-1 text-[11px]'>
              <ShieldAlert className='w-3.5 h-3.5' /> راجع السجل قبل القبول
            </span>
          ) : null}
        </div>
      ) : null}

      {/* رد العميل بفصال مضاد إن وُجد */}
      {hasCustomerCounter && myOffer?.counter_price_egp ? (
        <div className='rounded-2xl bg-blue-950/40 border border-blue-400/40 p-4 flex flex-wrap items-center justify-between gap-3 text-xs'>
          <div>
            <p className='font-extrabold text-blue-200 text-sm'>
              العميل أرسل فصالاً بسعر: {myOffer.counter_price_egp} جنيه
            </p>
            <p className='text-slate-300 mt-0.5'>
              يمكنك قبول سعر العميل فوراً أو إرسال عرض جديد.
            </p>
          </div>
          <button
            type='button'
            disabled={busyAction}
            onClick={() => onAcceptCustomerCounter(myOffer)}
            className='px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold cursor-pointer'
          >
            قبول سعر العميل ({myOffer.counter_price_egp} ج)
          </button>
        </div>
      ) : null}

      {/* القبول المباشر أو إرسال عرض سعر */}
      <div className='flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1'>
        <button
          type='button'
          disabled={busyAction}
          onClick={onDirectAccept}
          className='flex-1 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer'
        >
          <CheckCircle2 className='w-4 h-4' />
          <span>قبول فوري ({ride.offered_price_egp} جنيه)</span>
        </button>

        <div className='flex items-center gap-2'>
          <input
            type='number'
            min={5}
            value={offerPrice}
            onChange={(e) => setOfferPrice(e.target.value)}
            className='w-24 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold text-center outline-none'
          />
          <button
            type='button'
            disabled={busyAction}
            onClick={() => {
              const val = Number(offerPrice);
              if (!val || val < 5) return;
              onSendOffer(val);
            }}
            className='px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer'
          >
            <Send className='w-3.5 h-3.5' />
            <span>إرسال عرض</span>
          </button>
        </div>

        <button
          type='button'
          onClick={onDismiss}
          className='px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-300 font-bold inline-flex items-center justify-center gap-1 cursor-pointer'
        >
          <XCircle className='w-3.5 h-3.5' />
          <span>تجاهل</span>
        </button>
      </div>
    </div>
  );
}
