'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  RefreshCw,
  CheckCircle2,
  MapPin,
  DollarSign,
  PhoneCall,
  MessageCircle,
  ExternalLink,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface DriverLiveDispatchProps {
  driverId: string;
  villageId: string;
}

interface OpenRideCard {
  id: string;
  tracking_code: string;
  ride_type: 'passenger' | 'parcel';
  pickup_address: string;
  dropoff_address: string;
  offered_price_egp: number;
  round_trip_wait10: boolean;
  change_note: string;
  created_at: string;
}

interface ActiveAssignedRide {
  id: string;
  tracking_code: string;
  ride_type: 'passenger' | 'parcel';
  pickup_address: string;
  dropoff_address: string;
  final_price_egp: number | null;
  offered_price_egp: number;
  delivery_pin: string | null;
  status: 'accepted' | 'arrived' | 'in_progress';
  profiles: { full_name: string; phone: string | null } | null;
}

export default function DriverLiveDispatch({
  driverId,
  villageId,
}: DriverLiveDispatchProps) {
  const [openRides, setOpenRides] = useState<OpenRideCard[]>([]);
  const [activeRide, setActiveRide] = useState<ActiveAssignedRide | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyRideId, setBusyRideId] = useState<string | null>(null);
  const [offerPriceMap, setOfferPriceMap] = useState<Record<string, number>>(
    {},
  );
  const [pinInput, setPinInput] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function loadDispatchData(isManual = false) {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    setErrorMessage(null);
    try {
      const supabase = createClient();

      // التحقق من وجود رحلة نشطة للسائق أولاً (Anti-Hoarding)
      const { data: currentActive } = await supabase
        .from('rides')
        .select(
          `
          id, tracking_code, ride_type, pickup_address, dropoff_address,
          final_price_egp, offered_price_egp, delivery_pin, status,
          profiles:customer_id ( full_name, phone )
        `,
        )
        .eq('driver_id', driverId)
        .in('status', ['accepted', 'arrived', 'in_progress'])
        .order('accepted_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      setActiveRide(
        (currentActive as unknown as ActiveAssignedRide | null) || null,
      );

      if (!currentActive) {
        const { data: availableList } = await supabase
          .from('rides')
          .select(
            'id, tracking_code, ride_type, pickup_address, dropoff_address, offered_price_egp, round_trip_wait10, change_note, created_at',
          )
          .eq('village_id', villageId)
          .eq('status', 'open')
          .order('created_at', { ascending: false })
          .limit(20);

        setOpenRides((availableList as OpenRideCard[]) || []);
      } else {
        setOpenRides([]);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadDispatchData(false);

    const supabase = createClient();
    const channel = supabase
      .channel(`village-dispatch-${villageId}-${driverId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'rides',
          filter: `village_id=eq.${villageId}`,
        },
        () => {
          loadDispatchData(true);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [villageId, driverId]);

  async function handleAcceptRide(rideId: string) {
    setBusyRideId(rideId);
    setStatusMessage(null);
    setErrorMessage(null);

    const supabase = createClient();
    const { data, error } = await supabase.rpc('accept_ride', {
      p_ride_id: rideId,
      p_driver_id: driverId,
      p_agreed_price_egp: null,
    });

    const result = data as { ok?: boolean; message?: string } | null;
    setBusyRideId(null);

    if (error || !result?.ok) {
      setErrorMessage(result?.message || 'تم إسناد الطلب لسائق آخر.');
      loadDispatchData(true);
      return;
    }

    setStatusMessage(result.message || 'تم حجز الطلب بنجاح.');
    loadDispatchData(true);
  }

  async function handleSendOffer(ride: OpenRideCard) {
    const proposed = Number(
      offerPriceMap[ride.id] || ride.offered_price_egp + 5,
    );
    if (Number.isNaN(proposed) || proposed <= 0) return;

    setBusyRideId(ride.id);
    setStatusMessage(null);
    setErrorMessage(null);

    const supabase = createClient();
    const { error } = await supabase.from('ride_offers').upsert(
      {
        ride_id: ride.id,
        driver_id: driverId,
        proposed_price_egp: proposed,
        status: 'pending',
      },
      { onConflict: 'ride_id,driver_id' },
    );

    setBusyRideId(null);
    if (!error) {
      setStatusMessage(`تم إرسال عرض السعر (${proposed} جنيه) للعميل.`);
    }
  }

  async function handleMarkArrived() {
    if (!activeRide) return;
    const supabase = createClient();
    await supabase
      .from('rides')
      .update({
        status: 'arrived',
        driver_arrived_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', activeRide.id)
      .eq('driver_id', driverId);

    setStatusMessage('تم إرسال تنبيه للعميل: أنا وصلت عندك بره.');
    loadDispatchData(true);
  }

  async function handleCompleteRide() {
    if (!activeRide) return;
    setErrorMessage(null);

    if (activeRide.ride_type === 'parcel' && activeRide.delivery_pin) {
      if (pinInput.trim() !== activeRide.delivery_pin.trim()) {
        setErrorMessage(
          'كود الأمان المكون من 4 أرقام غير صحيح؛ اطلبه من المستلم أولاً.',
        );
        return;
      }
    }

    const supabase = createClient();
    const { error } = await supabase
      .from('rides')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', activeRide.id)
      .eq('driver_id', driverId);

    if (!error) {
      setPinInput('');
      setStatusMessage('تم إنهاء الرحلة بنجاح وأصبحت جاهزاً لطلبات جديدة.');
      loadDispatchData(true);
    }
  }

  return (
    <div className='rounded-3xl glass-panel p-5 sm:p-7 space-y-5 border-emerald-400/25'>
      <div className='flex items-center justify-between gap-3 border-b border-slate-400/15 pb-4'>
        <div>
          <h2 className='text-lg font-extrabold text-white'>
            Live Rides Queue
          </h2>
          <p className='text-xs text-slate-300'>
            الطلبات المفتوحة في قريتك أو الرحلة الجارية حالياً
          </p>
        </div>

        <button
          type='button'
          onClick={() => loadDispatchData(true)}
          className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer'
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {statusMessage ? (
        <div className='p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs flex items-center gap-2'>
          <CheckCircle2 className='w-4 h-4 shrink-0' />
          <span>{statusMessage}</span>
        </div>
      ) : null}

      {errorMessage ? (
        <div className='p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs'>
          {errorMessage}
        </div>
      ) : null}

      {loading ? (
        <p className='text-sm text-slate-300 text-center py-4'>
          Loading Queue...
        </p>
      ) : activeRide ? (
        /* شاشة الرحلة النشطة للسائق بأزرار عريضة وواضحة */
        <div className='p-5 rounded-2xl bg-slate-900/65 border border-emerald-400/35 space-y-4'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <span dir='ltr' className='text-sm font-extrabold text-emerald-300'>
              {activeRide.tracking_code} • {activeRide.status.toUpperCase()}
            </span>
            <Link
              href={`/orders/${activeRide.id}`}
              className='text-xs text-blue-300 hover:underline inline-flex items-center gap-1'
            >
              <span>Order Page</span>
              <ExternalLink className='w-3.5 h-3.5' />
            </Link>
          </div>

          <div className='space-y-1 text-sm text-slate-100'>
            <p>
              <strong>من:</strong> {activeRide.pickup_address}
            </p>
            <p>
              <strong>إلى:</strong> {activeRide.dropoff_address}
            </p>
            <p className='text-emerald-300 font-bold'>
              الأجرة:{' '}
              {activeRide.final_price_egp || activeRide.offered_price_egp} جنيه
            </p>
          </div>

          {activeRide.profiles?.phone ? (
            <div className='flex flex-wrap items-center gap-2.5'>
              <a
                href={`tel:${activeRide.profiles.phone}`}
                className='px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5'
              >
                <PhoneCall className='w-4 h-4' />
                <span>Call Customer</span>
              </a>
              <a
                href={`https://wa.me/2${activeRide.profiles.phone}`}
                target='_blank'
                rel='noopener noreferrer'
                className='px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5'
              >
                <MessageCircle className='w-4 h-4' />
                <span>WhatsApp</span>
              </a>
            </div>
          ) : null}

          {activeRide.ride_type === 'parcel' ? (
            <div className='space-y-1.5 pt-1'>
              <label className='text-xs font-bold text-amber-300'>
                أدخل كود أمان الأمانة (4 أرقام) من المستلم لإنهاء التسليم:
              </label>
              <input
                type='text'
                dir='ltr'
                maxLength={4}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder='1234'
                className='w-36 px-3.5 py-2 rounded-xl bg-slate-950/70 border border-amber-400/30 text-white text-base font-black tracking-widest text-center'
              />
            </div>
          ) : null}

          <div className='grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2'>
            <button
              type='button'
              onClick={handleMarkArrived}
              className='py-3.5 px-4 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-extrabold cursor-pointer'
            >
              أنا وصلت عندك بره
            </button>

            <button
              type='button'
              onClick={handleCompleteRide}
              className='py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold cursor-pointer'
            >
              Complete Ride
            </button>
          </div>
        </div>
      ) : openRides.length === 0 ? (
        <p className='text-sm text-slate-300 text-center py-6'>
          لا توجد طلبات مفتوحة في قريتك الآن. اضغط <strong>Refresh</strong>{' '}
          للتحديث الفوري.
        </p>
      ) : (
        <div className='space-y-3'>
          {openRides.map((r) => {
            const currentOfferVal =
              offerPriceMap[r.id] ?? r.offered_price_egp + 5;
            return (
              <div
                key={r.id}
                className='p-4 rounded-2xl bg-slate-900/60 border border-slate-400/15 space-y-3'
              >
                <div className='flex items-center justify-between gap-2'>
                  <span
                    dir='ltr'
                    className='text-xs font-extrabold text-blue-300'
                  >
                    {r.tracking_code} • {r.ride_type.toUpperCase()}
                  </span>
                  <span className='text-sm font-extrabold text-emerald-300 flex items-center gap-1'>
                    <DollarSign className='w-4 h-4' />
                    {r.offered_price_egp} ج
                  </span>
                </div>

                <div className='space-y-1 text-xs sm:text-sm text-slate-100'>
                  <p className='flex items-center gap-1.5'>
                    <MapPin className='w-3.5 h-3.5 text-purple-400 shrink-0' />
                    <span>
                      <strong>من:</strong> {r.pickup_address}
                    </span>
                  </p>
                  <p className='flex items-center gap-1.5'>
                    <MapPin className='w-3.5 h-3.5 text-emerald-400 shrink-0' />
                    <span>
                      <strong>إلى:</strong> {r.dropoff_address}
                    </span>
                  </p>
                </div>

                <div className='flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-400/15'>
                  <button
                    type='button'
                    disabled={busyRideId === r.id}
                    onClick={() => handleAcceptRide(r.id)}
                    className='px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold cursor-pointer'
                  >
                    {busyRideId === r.id ? 'Accepting...' : 'Accept Ride'}
                  </button>

                  <div className='flex items-center gap-1.5'>
                    <input
                      type='number'
                      min={5}
                      value={currentOfferVal}
                      onChange={(e) =>
                        setOfferPriceMap((prev) => ({
                          ...prev,
                          [r.id]: Number(e.target.value),
                        }))
                      }
                      className='w-20 px-2.5 py-2 rounded-xl bg-slate-950/70 border border-slate-400/20 text-white text-xs font-bold text-center'
                    />
                    <button
                      type='button'
                      disabled={busyRideId === r.id}
                      onClick={() => handleSendOffer(r)}
                      className='px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer'
                    >
                      Offer
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
