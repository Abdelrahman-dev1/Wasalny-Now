'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Radio, ShieldCheck, ExternalLink, CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface VillageDispatchRow {
  id: string;
  name: string;
  base_fare_egp: number;
  max_fare_egp: number;
  telegram_chat_id: string | null;
  is_active: boolean;
}

export default function AdminControlsPage() {
  const [villages, setVillages] = useState<VillageDispatchRow[]>([]);
  const [pinRequiredForParcels, setPinRequiredForParcels] = useState(true);
  const [negotiationEnabled, setNegotiationEnabled] = useState(true);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data } = await supabase
        .from('villages')
        .select(
          'id, name, base_fare_egp, max_fare_egp, telegram_chat_id, is_active',
        )
        .order('name', { ascending: true });
      setVillages((data as VillageDispatchRow[]) || []);

      if (typeof window !== 'undefined') {
        const storedPin = window.localStorage.getItem(
          'wasalny_ctrl_parcel_pin',
        );
        const storedNeg = window.localStorage.getItem(
          'wasalny_ctrl_negotiation',
        );
        if (storedPin !== null) setPinRequiredForParcels(storedPin === '1');
        if (storedNeg !== null) setNegotiationEnabled(storedNeg === '1');
      }
    }
    load();
  }, []);

  function saveLocalControls() {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      'wasalny_ctrl_parcel_pin',
      pinRequiredForParcels ? '1' : '0',
    );
    window.localStorage.setItem(
      'wasalny_ctrl_negotiation',
      negotiationEnabled ? '1' : '0',
    );
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  }

  return (
    <div className='space-y-6'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-xl font-extrabold text-white'>
            الربط والتحكم التشغيلي
          </h1>
          <p className='text-xs text-slate-300'>
            متابعة ربط القرى بجروبات تيليجرام وضوابط الأمان والتفاوض.
          </p>
        </div>

        <div className='flex items-center gap-2'>
          <Link
            href='/admin/villages'
            className='px-3.5 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/35 border border-blue-400/30 text-blue-200 text-xs font-bold inline-flex items-center gap-1.5'
          >
            <span>إدارة القرى و Chat ID</span>
            <ExternalLink className='w-3.5 h-3.5' />
          </Link>
        </div>
      </div>

      {/* مفاتيح التحكم السريعة */}
      <div className='rounded-2xl glass-panel p-5 border border-slate-400/15 space-y-4 text-xs'>
        <div className='flex items-center gap-2 text-sm font-extrabold text-white'>
          <ShieldCheck className='w-4 h-4 text-emerald-400' />
          <span>ضوابط التنفيذ والتفاوض</span>
        </div>

        <label className='flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-900/60 border border-slate-800 cursor-pointer'>
          <span className='text-slate-200 font-bold'>
            تفعيل كود أمان من 4 أرقام عند تسليم الأمانات
          </span>
          <input
            type='checkbox'
            checked={pinRequiredForParcels}
            onChange={(e) => setPinRequiredForParcels(e.target.checked)}
            className='w-4 h-4 accent-emerald-500'
          />
        </label>

        <label className='flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-900/60 border border-slate-800 cursor-pointer'>
          <span className='text-slate-200 font-bold'>
            السماح للسائق بإرسال عروض أسعار للتفاوض على الطلبات المفتوحة
          </span>
          <input
            type='checkbox'
            checked={negotiationEnabled}
            onChange={(e) => setNegotiationEnabled(e.target.checked)}
            className='w-4 h-4 accent-purple-500'
          />
        </label>

        <div className='flex items-center gap-3'>
          <button
            type='button'
            onClick={saveLocalControls}
            className='px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold cursor-pointer'
          >
            حفظ الضوابط
          </button>
          {savedToast ? (
            <span className='text-emerald-300 font-bold inline-flex items-center gap-1'>
              <CheckCircle2 className='w-4 h-4' /> تم الحفظ
            </span>
          ) : null}
        </div>
      </div>

      {/* حالة ربط القرى بتيليجرام */}
      <div className='rounded-2xl glass-panel p-5 border border-slate-400/15 space-y-3 text-xs'>
        <div className='flex items-center gap-2 text-sm font-extrabold text-white'>
          <Radio className='w-4 h-4 text-blue-400' />
          <span>حالة ربط القرى ببوت تيليجرام</span>
        </div>

        <div className='divide-y divide-slate-800'>
          {villages.map((v) => (
            <div
              key={v.id}
              className='py-2.5 flex flex-wrap items-center justify-between gap-2'
            >
              <div>
                <p className='font-bold text-white text-sm'>{v.name}</p>
                <p className='text-slate-400'>
                  الأجرة: {v.base_fare_egp} - {v.max_fare_egp} ج
                </p>
              </div>
              <span
                dir='ltr'
                className={`px-3 py-1 rounded-full font-bold ${
                  v.telegram_chat_id
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                    : 'bg-amber-500/15 text-amber-300 border border-amber-400/30'
                }`}
              >
                {v.telegram_chat_id
                  ? `TG: ${v.telegram_chat_id}`
                  : 'No Telegram ID'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
