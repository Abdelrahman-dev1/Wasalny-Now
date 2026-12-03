'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  RefreshCw,
  PhoneCall,
  MessageCircle,
  TrendingUp,
  Share2,
  AlertOctagon,
  UserX,
  CheckCircle2,
  Megaphone,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { saveActiveRideCache, clearActiveRideCache } from '@/lib/offline-cache';
import { SITE_CONFIG } from '@/app/config/site';
import RideRatingBox from '@/components/order/RideRatingBox';
import CompletionRewardsBox from '@/components/order/CompletionRewardsBox';
import LostAndFoundBox from '@/components/order/LostAndFoundBox';
// import { SITE_CONFIG } from '@/config/site';

interface RideDetail {
  id: string;
  tracking_code: string;
  village_id: string;
  customer_id: string;
  driver_id: string | null;
  ride_type: 'passenger' | 'parcel';
  pickup_address: string;
  dropoff_address: string;
  offered_price_egp: number;
  final_price_egp: number | null;
  round_trip_wait10: boolean;
  change_note: string;
  delivery_pin: string | null;
  status: string;
  created_at: string;
  villages: { name: string; max_fare_egp: number } | null;
}

interface OfferRow {
  id: string;
  driver_id: string;
  proposed_price_egp: number;
  status: string;
  drivers: {
    rating_avg: number;
    vehicle_type: string;
    profiles: { full_name: string } | null;
  } | null;
}

interface AssignedDriverInfo {
  id: string;
  vehicle_type: string;
  rating_avg: number;
  profiles: { full_name: string; phone: string | null } | null;
}

interface WaitingAd {
  id: string;
  title: string;
  body_text: string;
}

export default function OrderTrackingPage() {
  const params = useParams<{ id: string }>();
  const rideId = params?.id || '';

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [ride, setRide] = useState<RideDetail | null>(null);
  const [offers, setOffers] = useState<OfferRow[]>([]);
  const [assignedDriver, setAssignedDriver] =
    useState<AssignedDriverInfo | null>(null);
  const [waitingAd, setWaitingAd] = useState<WaitingAd | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function loadOrderData(isManualRefresh = false) {
    if (!rideId) return;
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);

    setErrorMsg(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setCurrentUserId(user?.id || null);

      const { data: rideRow } = await supabase
        .from('rides')
        .select(
          `
          id, tracking_code, village_id, customer_id, driver_id, ride_type,
          pickup_address, dropoff_address, offered_price_egp, final_price_egp,
          round_trip_wait10, change_note, delivery_pin, status, created_at,
          villages:village_id ( name, max_fare_egp )
        `,
        )
        .eq('id', rideId)
        .maybeSingle();

      if (!rideRow) {
        setRide(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const typedRide = rideRow as unknown as RideDetail;
      setRide(typedRide);

      if (['completed', 'cancelled', 'expired'].includes(typedRide.status)) {
        clearActiveRideCache();
      } else {
        saveActiveRideCache({
          rideId: typedRide.id,
          villageName: typedRide.villages?.name || 'القرية',
          status: typedRide.status,
          pickupText: typedRide.pickup_address,
          dropoffText: typedRide.dropoff_address,
          priceEgp: typedRide.final_price_egp || typedRide.offered_price_egp,
          updatedAt: new Date().toISOString(),
        });
      }

      // جلب عروض التفاوض النشطة
      const { data: offersList } = await supabase
        .from('ride_offers')
        .select(
          `
          id, driver_id, proposed_price_egp, status,
          drivers:driver_id ( rating_avg, vehicle_type, profiles:user_id ( full_name ) )
        `,
        )
        .eq('ride_id', rideId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      setOffers((offersList as unknown as OfferRow[]) || []);

      // جلب بيانات السائق المسند إليه الطلب إن وجد
      if (typedRide.driver_id) {
        const { data: drv } = await supabase
          .from('drivers')
          .select(
            'id, vehicle_type, rating_avg, profiles:user_id ( full_name, phone )',
          )
          .eq('id', typedRide.driver_id)
          .maybeSingle();
        setAssignedDriver((drv as unknown as AssignedDriverInfo) || null);
      } else {
        setAssignedDriver(null);
      }

      // جلب إعلان محلي نظيف للقرية في شاشة الانتظار
      const { data: adRow } = await supabase
        .from('ads')
        .select('id, title, body_text')
        .eq('placement', 'waiting_card')
        .eq('is_active', true)
        .or(`village_id.eq.${typedRide.village_id},village_id.is.null`)
        .limit(1)
        .maybeSingle();

      setWaitingAd((adRow as WaitingAd | null) || null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadOrderData(false);
    if (!rideId) return;

    const supabase = createClient();
    const channel = supabase
      .channel(`ride-live-${rideId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'rides',
          filter: `id=eq.${rideId}`,
        },
        () => {
          loadOrderData(true);
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'ride_offers',
          filter: `ride_id=eq.${rideId}`,
        },
        () => {
          loadOrderData(true);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rideId]);

  async function handleBoostPrice() {
    if (!ride || ride.status !== 'open') return;
    setErrorMsg(null);
    setNotice(null);

    const maxFare = ride.villages?.max_fare_egp || 500;
    const nextPrice = Math.min(ride.offered_price_egp + 5, maxFare);
    if (nextPrice === ride.offered_price_egp) {
      setErrorMsg('وصلت للحد الأقصى المعتمد للأجرة في هذه القرية.');
      return;
    }

    const supabase = createClient();
    const { error } = await supabase
      .from('rides')
      .update({
        offered_price_egp: nextPrice,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ride.id)
      .eq('status', 'open');

    if (!error) {
      setNotice(`تم رفع السعر المقترح إلى ${nextPrice} جنيه لتسريع القبول.`);
      loadOrderData(true);
    }
  }

  async function handleAcceptOffer(offerId: string) {
    if (!currentUserId) return;
    setErrorMsg(null);
    setNotice(null);

    const supabase = createClient();
    const { data, error } = await supabase.rpc('accept_ride_offer', {
      p_offer_id: offerId,
      p_customer_id: currentUserId,
    });

    const result = data as { ok?: boolean; message?: string } | null;
    if (error || !result?.ok) {
      setErrorMsg(result?.message || 'تعذر قبول العرض حالياً.');
      loadOrderData(true);
      return;
    }

    setNotice(result.message || 'تم تأكيد السائق.');
    loadOrderData(true);
  }

  async function handleRejectOffer(offerId: string) {
    const supabase = createClient();
    await supabase
      .from('ride_offers')
      .update({ status: 'rejected' })
      .eq('id', offerId);
    loadOrderData(true);
  }

  async function handleReleaseLateDriver() {
    if (!ride || !ride.driver_id) return;
    const supabase = createClient();
    await supabase
      .from('rides')
      .update({
        driver_id: null,
        final_price_egp: null,
        status: 'open',
        accepted_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', ride.id);

    setNotice('تم تحرير الطلب وإعادة فتحه لسائقين آخرين.');
    loadOrderData(true);
  }

  async function handleSosAlert() {
    if (!ride || !currentUserId) return;
    let lat: number | null = null;
    let lng: number | null = null;

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>(
          (resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              timeout: 4000,
            });
          },
        );
        lat = Number(pos.coords.latitude.toFixed(6));
        lng = Number(pos.coords.longitude.toFixed(6));
      } catch {
        // المتابعة حتى لو لم يُتح المستخدم الموقع
      }
    }

    const supabase = createClient();
    await supabase.from('disputes').insert({
      ride_id: ride.id,
      reporter_id: currentUserId,
      category: 'safety_sos',
      details_text: `تنبيه طوارئ SOS على الرحلة ${ride.tracking_code} (${ride.pickup_address} -> ${ride.dropoff_address})`,
      last_lat: lat,
      last_lng: lng,
      status: 'open',
    });

    const sosText = encodeURIComponent(
      `تنبيه طوارئ SOS من Wasalny-Now - كود الرحلة: ${ride.tracking_code} - الموقع: ${
        lat && lng ? `${lat},${lng}` : ride.pickup_address
      }`,
    );
    window.open(
      `https://wa.me/2${SITE_CONFIG.adminPhone}?text=${sosText}`,
      '_blank',
    );
  }

  function handleShareWithFamily() {
    if (!ride) return;
    const driverName = assignedDriver?.profiles?.full_name || 'سائق المنصة';
    const driverPhone = assignedDriver?.profiles?.phone || '';
    const text = encodeURIComponent(
      `مشاركة تفاصيل رحلتي على Wasalny-Now:\nالكود: ${ride.tracking_code}\nمن: ${ride.pickup_address}\nإلى: ${ride.dropoff_address}\nالسائق: ${driverName} ${driverPhone}\nرابط المتابعة: ${window.location.href}`,
    );
    window.open(`https://wa.me/?text=${text}`, '_blank');
  }

  if (loading) {
    return (
      <div className='rounded-2xl glass-panel p-8 text-center text-slate-300 text-sm'>
        Loading Order Status...
      </div>
    );
  }

  if (!ride) {
    return (
      <div className='rounded-2xl glass-panel p-8 text-center text-slate-300 text-sm'>
        الطلب غير موجود أو تم حذفه.
      </div>
    );
  }

 const isOwner = currentUserId === ride.customer_id;
 const activePrice = ride.final_price_egp || ride.offered_price_egp;

 return (
   <div className='max-w-2xl mx-auto space-y-5'>
     {/* بطاقة حالة الطلب */}
     <div className='rounded-3xl glass-panel p-6 space-y-4'>
       <div className='flex flex-wrap items-center justify-between gap-3 border-b border-slate-400/15 pb-4'>
         <div>
           <div className='flex items-center gap-2'>
             <span dir='ltr' className='text-base font-extrabold text-blue-300'>
               {ride.tracking_code}
             </span>
             <span
               dir='ltr'
               className='px-3 py-0.5 rounded-full text-xs font-extrabold uppercase bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
             >
               {ride.status}
             </span>
           </div>
           <p className='text-xs text-slate-300 mt-1'>
             القرية: <strong>{ride.villages?.name}</strong> • السعر:{' '}
             <strong className='text-emerald-300'>{activePrice} جنيه</strong>
           </p>
         </div>

         <button
           type='button'
           onClick={() => loadOrderData(true)}
           className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer'
         >
           <RefreshCw
             className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
           />
           <span>Refresh</span>
         </button>
       </div>

       <div className='space-y-1.5 text-sm text-slate-200'>
         <p>
           <strong>من:</strong> {ride.pickup_address}
         </p>
         <p>
           <strong>إلى:</strong> {ride.dropoff_address}
         </p>
         {ride.round_trip_wait10 ? (
           <p className='text-xs text-purple-300 font-bold'>
             يشمل ذهاب وعودة مع انتظار 10 دقائق
           </p>
         ) : null}
       </div>

       {/* كود أمان الأمانات يظهر للعميل صاحب الطلب فقط */}
       {ride.ride_type === 'parcel' && ride.delivery_pin && isOwner ? (
         <div className='p-4 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-between gap-3'>
           <span className='text-xs font-bold text-emerald-200'>
             كود أمان التسليم للمستلم (4 أرقام):
           </span>
           <span
             dir='ltr'
             className='text-xl font-black tracking-widest text-white bg-slate-900/70 px-3.5 py-1 rounded-xl'
           >
             {ride.delivery_pin}
           </span>
         </div>
       ) : null}

       {notice ? (
         <div className='p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs flex items-center gap-2'>
           <CheckCircle2 className='w-4 h-4 shrink-0' />
           <span>{notice}</span>
         </div>
       ) : null}

       {errorMsg ? (
         <div className='p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs'>
           {errorMsg}
         </div>
       ) : null}

       {/* أزرار تسريع الطلب ومشاركة الرحلة والطوارئ */}
       <div className='flex flex-wrap items-center gap-2.5 pt-2'>
         {ride.status === 'open' && isOwner ? (
           <button
             type='button'
             onClick={handleBoostPrice}
             className='px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer'
           >
             <TrendingUp className='w-4 h-4' />
             <span>+5 EGP Boost</span>
           </button>
         ) : null}

         <button
           type='button'
           onClick={handleShareWithFamily}
           className='px-4 py-2.5 rounded-xl bg-blue-600/25 hover:bg-blue-600/40 border border-blue-400/35 text-blue-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer'
         >
           <Share2 className='w-4 h-4' />
           <span>Share Trip</span>
         </button>

         {isOwner ? (
           <button
             type='button'
             onClick={handleSosAlert}
             className='px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer'
           >
             <AlertOctagon className='w-4 h-4' />
             <span>SOS</span>
           </button>
         ) : null}
       </div>
     </div>

     {/* بيانات السائق المسند إليه الطلب */}
     {assignedDriver ? (
       <div className='rounded-2xl glass-panel p-5 border-emerald-400/30 space-y-4'>
         <div className='flex flex-wrap items-center justify-between gap-3'>
           <div>
             <h2 className='text-base font-extrabold text-white'>
               السائق: {assignedDriver.profiles?.full_name || 'Driver'}
             </h2>
             <p className='text-xs text-slate-300'>
               المركبة: {assignedDriver.vehicle_type} • التقييم:{' '}
               {assignedDriver.rating_avg} ★
             </p>
           </div>

           <div className='flex items-center gap-2'>
             {assignedDriver.profiles?.phone ? (
               <>
                 <a
                   href={`tel:${assignedDriver.profiles.phone}`}
                   className='px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5'
                 >
                   <PhoneCall className='w-3.5 h-3.5' />
                   <span>Call</span>
                 </a>
                 <a
                   href={`https://wa.me/2${assignedDriver.profiles.phone}`}
                   target='_blank'
                   rel='noopener noreferrer'
                   className='px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5'
                 >
                   <MessageCircle className='w-3.5 h-3.5' />
                   <span>WhatsApp</span>
                 </a>
               </>
             ) : null}
           </div>
         </div>

         {isOwner && ['accepted', 'arrived'].includes(ride.status) ? (
           <button
             type='button'
             onClick={handleReleaseLateDriver}
             className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-rose-600/30 border border-white/15 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer'
           >
             <UserX className='w-3.5 h-3.5 text-rose-300' />
             <span>Release Late Driver</span>
           </button>
         ) : null}
       </div>
     ) : null}

     {/* عروض التفاوض اللحظي أثناء انتظار السائق */}
     {ride.status === 'open' && offers.length > 0 && isOwner ? (
       <div className='rounded-2xl glass-panel p-5 border-purple-400/30 space-y-3'>
         <h2 className='text-sm font-extrabold text-white'>
           عروض أسعار من السائقين ({offers.length})
         </h2>
         {offers.map((offer) => (
           <div
             key={offer.id}
             className='p-3.5 rounded-xl bg-slate-900/60 border border-slate-400/15 flex items-center justify-between gap-3'
           >
             <div className='text-xs text-slate-200'>
               <p className='font-bold text-white'>
                 {offer.drivers?.profiles?.full_name || 'Driver'} •{' '}
                 <span className='text-emerald-300 font-extrabold'>
                   {offer.proposed_price_egp} جنيه
                 </span>
               </p>
               <p className='text-slate-400'>
                 {offer.drivers?.vehicle_type} •{' '}
                 {offer.drivers?.rating_avg || 5} ★
               </p>
             </div>

             <div className='flex items-center gap-2'>
               <button
                 type='button'
                 onClick={() => handleAcceptOffer(offer.id)}
                 className='px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer'
               >
                 Accept
               </button>
               <button
                 type='button'
                 onClick={() => handleRejectOffer(offer.id)}
                 className='px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-300 text-xs font-bold cursor-pointer'
               >
                 Decline
               </button>
             </div>
           </div>
         ))}
       </div>
     ) : null}

     {/* كارت إعلاني محلي نظيف للقرية في شاشة الانتظار */}
     {waitingAd ? (
       <div className='rounded-2xl glass-panel p-4 border-blue-400/25 flex items-start gap-3'>
         <Megaphone className='w-5 h-5 text-blue-400 shrink-0 mt-0.5' />
         <div className='space-y-0.5 text-xs'>
           <p className='font-extrabold text-white'>{waitingAd.title}</p>
           <p className='text-slate-300 leading-relaxed'>
             {waitingAd.body_text}
           </p>
         </div>
       </div>
     ) : null}

     {/* المفقودات ومكافآت الإتمام وتقييم الرحلة */}
     {currentUserId ? (
       <div className='space-y-4'>
         <LostAndFoundBox
           referenceTimestamp={ride.created_at}
           reporterId={currentUserId}
           rideId={ride.id}
           trackingCode={ride.tracking_code}
         />

         {ride.status === 'completed' && isOwner ? (
           <>
             <CompletionRewardsBox
               userId={currentUserId}
               villageId={ride.village_id}
             />

             {assignedDriver ? (
               <RideRatingBox
                 rideId={ride.id}
                 customerId={currentUserId}
                 driverId={assignedDriver.id}
                 driverName={assignedDriver.profiles?.full_name || 'Driver'}
               />
             ) : null}
           </>
         ) : null}
       </div>
     ) : null}
   </div>
 );
}
