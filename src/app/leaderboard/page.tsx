'use client';

import { useEffect, useState } from 'react';
import { Award, RefreshCw, Star } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface LeaderboardDriver {
  id: string;
  vehicle_type: string;
  rating_avg: number;
  completed_trips: number;
  profiles: { full_name: string } | null;
  villages: { name: string } | null;
}

export default function LeaderboardPage() {
  const [drivers, setDrivers] = useState<LeaderboardDriver[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadLeaderboard() {
    setLoading(true);
    const supabase = createClient();
    const { data } = await supabase
      .from('drivers')
      .select(
        `
        id, vehicle_type, rating_avg, completed_trips,
        profiles:user_id ( full_name ),
        villages:village_id ( name )
      `,
      )
      .eq('approval_status', 'approved')
      .order('completed_trips', { ascending: false })
      .order('rating_avg', { ascending: false })
      .limit(20);

    setDrivers((data as unknown as LeaderboardDriver[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    loadLeaderboard();
  }, []);

  return (
    <div className='max-w-3xl mx-auto space-y-6'>
      <div className='flex items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl font-extrabold text-white flex items-center gap-2'>
            <Award className='w-6 h-6 text-amber-400' />
            <span>لوحة الشرف الشهرية للسائقين</span>
          </h1>
          <p className='text-xs sm:text-sm text-slate-300'>
            أكثر السائقين التزاماً وإتماماً للرحلات والتقييم الإيجابي في القرى
          </p>
        </div>

        <button
          type='button'
          onClick={loadLeaderboard}
          className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer'
        >
          <RefreshCw className='w-3.5 h-3.5' />
          <span>Refresh</span>
        </button>
      </div>

      <div className='rounded-3xl glass-panel p-5 sm:p-6 space-y-3'>
        {loading ? (
          <p className='text-sm text-slate-300 text-center py-6'>
            Loading Leaderboard...
          </p>
        ) : drivers.length === 0 ? (
          <p className='text-sm text-slate-300 text-center py-6'>
            لا توجد بيانات سائقين معتمدين بعد.
          </p>
        ) : (
          drivers.map((d, idx) => (
            <div
              key={d.id}
              className='p-4 rounded-2xl bg-slate-900/55 border border-slate-400/15 flex items-center justify-between gap-3'
            >
              <div className='flex items-center gap-3'>
                <span className='w-8 h-8 rounded-full bg-purple-600/30 border border-purple-400/40 text-purple-200 font-black text-xs flex items-center justify-center'>
                  #{idx + 1}
                </span>
                <div>
                  <p className='text-sm font-extrabold text-white'>
                    {d.profiles?.full_name || 'Driver'}
                  </p>
                  <p className='text-xs text-slate-300'>
                    {d.villages?.name || 'القرية'} • {d.vehicle_type}
                  </p>
                </div>
              </div>

              <div className='text-left space-y-0.5'>
                <p className='text-xs font-extrabold text-emerald-300'>
                  {d.completed_trips} رحلة مكتملة
                </p>
                <p className='text-xs text-amber-300 font-bold inline-flex items-center gap-1'>
                  <Star className='w-3.5 h-3.5 fill-amber-400 text-amber-400' />
                  <span>{Number(d.rating_avg || 5).toFixed(1)}</span>
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
