'use client';

import { useEffect, useState } from 'react';
import { Gift, Megaphone } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface ActivePromo {
  id: string;
  title: string;
  description: string;
  reward_value_egp: number;
  required_rides_count: number;
}

interface ActiveAdItem {
  id: string;
  title: string;
  body_text: string;
  placement: string;
}

function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
  }
  return result;
}

export default function HomePromosAndAds() {
  const [promos, setPromos] = useState<ActivePromo[]>([]);
  const [ads, setAds] = useState<ActiveAdItem[]>([]);

  useEffect(() => {
    let active = true;

    async function loadPromosAndAds() {
      try {
        const supabase = createClient();
        const [promosRes, adsRes] = await Promise.all([
          supabase
            .from('rewards_rules')
            .select(
              'id, title, description, reward_value_egp, required_rides_count',
            )
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(3),
          supabase
            .from('ads')
            .select('id, title, body_text, placement')
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(3),
        ]);

        if (!active) return;

        setPromos(uniqueById((promosRes.data as ActivePromo[]) || []));
        setAds(uniqueById((adsRes.data as ActiveAdItem[]) || []));
      } catch {
        // تجاهل في حالة ضعف الاتصال
      }
    }

    loadPromosAndAds();

    return () => {
      active = false;
    };
  }, []);

  if (promos.length === 0 && ads.length === 0) return null;

  const twoColumns = promos.length > 0 && ads.length > 0;

  return (
    <section
      className={`grid grid-cols-1 ${
        twoColumns ? 'lg:grid-cols-2' : 'lg:grid-cols-1'
      } gap-4 items-start`}
    >
      {promos.length > 0 ? (
        <div className='rounded-2xl glass-panel p-4 sm:p-5 border-emerald-400/25 space-y-3'>
          <div className='flex items-center gap-2 text-sm font-extrabold text-emerald-300'>
            <Gift className='w-4 h-4 shrink-0' />
            <span>عروض ومكافآت الرحلات الفعّالة حالياً</span>
          </div>

          <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
            {promos.map((p) => (
              <div
                key={p.id}
                className='p-3.5 rounded-xl bg-slate-900/55 border border-slate-400/15 space-y-1 text-xs'
              >
                <p className='font-extrabold text-white'>{p.title}</p>
                <p className='text-slate-300 leading-relaxed'>
                  {p.description}
                </p>
                <p className='text-emerald-300 font-bold pt-1'>
                  قيمة المكافأة: {p.reward_value_egp} ج • بعد{' '}
                  {p.required_rides_count} رحلة
                </p>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {ads.length > 0 ? (
        <div className='rounded-2xl glass-panel p-4 sm:p-5 border-blue-400/25 space-y-3'>
          <div className='flex items-center gap-2 text-sm font-extrabold text-blue-300'>
            <Megaphone className='w-4 h-4 shrink-0' />
            <span>إعلانات ورعاة القرية</span>
          </div>

          <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
            {ads.map((a) => (
              <div
                key={a.id}
                className='p-3.5 rounded-xl bg-slate-900/55 border border-slate-400/15 space-y-1 text-xs'
              >
                <p className='font-extrabold text-white'>{a.title}</p>
                <p className='text-slate-300 leading-relaxed'>{a.body_text}</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
