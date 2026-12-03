'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Repeat, ArrowLeft, Navigation } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { getActiveRideCache, type CachedRideState } from '@/lib/offline-cache';

interface LastRideSummary {
  id: string;
  pickup_address: string;
  dropoff_address: string;
  offered_price_egp: number;
}

export default function QuickReorderBanner() {
  const [cachedRide, setCachedRide] = useState<CachedRideState | null>(null);
  const [lastRide, setLastRide] = useState<LastRideSummary | null>(null);

  useEffect(() => {
    const local = getActiveRideCache();
    if (
      local &&
      !['completed', 'cancelled', 'expired'].includes(local.status)
    ) {
      setCachedRide(local);
    }

    async function fetchLastRide() {
      try {
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return;

        const { data } = await supabase
          .from('rides')
          .select('id, pickup_address, dropoff_address, offered_price_egp')
          .eq('customer_id', user.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (data) {
          setLastRide(data as LastRideSummary);
        }
      } catch {
        // تجاهل في حالة عدم الاتصال
      }
    }

    fetchLastRide();
  }, []);

  if (!cachedRide && !lastRide) return null;

  return (
    <div className='space-y-3'>
      {cachedRide ? (
        <div className='rounded-2xl glass-panel border border-emerald-400/35 p-4 flex flex-wrap items-center justify-between gap-3'>
          <div className='space-y-0.5'>
            <div className='flex items-center gap-2 text-sm font-extrabold text-emerald-300'>
              <Navigation className='w-4 h-4 animate-pulse' />
              <span>لديك رحلة نشطة حالياً ({cachedRide.villageName})</span>
            </div>
            <p className='text-xs text-slate-200'>
              من {cachedRide.pickupText} إلى {cachedRide.dropoffText} •{' '}
              {cachedRide.priceEgp} ج
            </p>
          </div>

          <Link
            href={`/orders/${cachedRide.rideId}`}
            className='px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5'
          >
            <span>Resume Ride</span>
            <ArrowLeft className='w-3.5 h-3.5' />
          </Link>
        </div>
      ) : null}

      {lastRide ? (
        <div className='rounded-2xl glass-panel border border-blue-400/25 p-4 flex flex-wrap items-center justify-between gap-3'>
          <div className='space-y-0.5'>
            <div className='flex items-center gap-2 text-xs font-bold text-blue-300'>
              <Repeat className='w-3.5 h-3.5' />
              <span>إعادة آخر مشوار بضغطة واحدة</span>
            </div>
            <p className='text-xs sm:text-sm text-white font-semibold'>
              من {lastRide.pickup_address} إلى {lastRide.dropoff_address} (
              {lastRide.offered_price_egp} ج)
            </p>
          </div>

          <Link
            href={`/order/new?repeat=${lastRide.id}`}
            className='px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold'
          >
            Repeat Last Ride
          </Link>
        </div>
      ) : null}
    </div>
  );
}
