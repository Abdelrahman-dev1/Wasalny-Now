'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Search, Repeat, ArrowLeft, RefreshCw } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface HistoryRideRow {
  id: string;
  tracking_code: string;
  pickup_address: string;
  dropoff_address: string;
  offered_price_egp: number;
  final_price_egp: number | null;
  status: string;
  created_at: string;
}

export default function TrackAndHistoryPage() {
  const router = useRouter();
  const [codeInput, setCodeInput] = useState('');
  const [history, setHistory] = useState<HistoryRideRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchError, setSearchError] = useState<string | null>(null);

  async function loadMyHistory() {
    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setHistory([]);
        setLoading(false);
        return;
      }

      const { data } = await supabase
        .from('rides')
        .select(
          'id, tracking_code, pickup_address, dropoff_address, offered_price_egp, final_price_egp, status, created_at',
        )
        .eq('customer_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20);

      setHistory((data as HistoryRideRow[]) || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMyHistory();
  }, []);

  async function handleSearchByCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSearchError(null);
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned) return;

    const supabase = createClient();
    const { data } = await supabase
      .from('rides')
      .select('id')
      .eq('tracking_code', cleaned)
      .maybeSingle();

    if (!data?.id) {
      setSearchError(
        'لم يتم العثور على طلب بهذا الكود. تأكد من كتابته مثل WN-123456.',
      );
      return;
    }

    router.push(`/orders/${data.id}`);
  }

  return (
    <div className='max-w-3xl mx-auto space-y-6'>
      <form
        onSubmit={handleSearchByCode}
        className='rounded-3xl glass-panel p-6 space-y-4'
      >
        <h1 className='text-2xl font-extrabold text-white'>Track Order</h1>
        <p className='text-xs sm:text-sm text-slate-300'>
          أدخل كود التتبع الخاص بالطلب لمتابعة الحالة والموقع فوراً
        </p>

        <div className='flex flex-col sm:flex-row gap-2.5'>
          <div className='relative flex-1'>
            <Search className='w-4 h-4 text-slate-400 absolute right-3.5 top-3.5' />
            <input
              type='text'
              dir='ltr'
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder='WN-123456'
              className='w-full pr-10 pl-4 py-2.5 rounded-xl bg-slate-900/75 border border-slate-400/20 text-white text-sm text-right'
            />
          </div>
          <button
            type='submit'
            className='px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm cursor-pointer'
          >
            Track Now
          </button>
        </div>

        {searchError ? (
          <p className='text-xs text-rose-300'>{searchError}</p>
        ) : null}
      </form>

      {/* سجل رحلات العميل مع زر إعادة الطلب بجانب كل رحلة */}
      <div className='rounded-3xl glass-panel p-6 space-y-4'>
        <div className='flex items-center justify-between'>
          <h2 className='text-base font-extrabold text-white'>
            سجل رحلاتي السابقة
          </h2>
          <button
            type='button'
            onClick={loadMyHistory}
            className='px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer'
          >
            <RefreshCw className='w-3.5 h-3.5' />
            <span>Refresh</span>
          </button>
        </div>

        {loading ? (
          <p className='text-xs text-slate-300 text-center py-4'>
            Loading History...
          </p>
        ) : history.length === 0 ? (
          <p className='text-xs text-slate-300 text-center py-4'>
            لا توجد رحلات سابقة في حسابك حتى الآن.
          </p>
        ) : (
          <div className='space-y-3'>
            {history.map((item) => (
              <div
                key={item.id}
                className='p-4 rounded-2xl bg-slate-900/55 border border-slate-400/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3'
              >
                <div className='space-y-1'>
                  <div className='flex items-center gap-2'>
                    <span
                      dir='ltr'
                      className='text-xs font-extrabold text-blue-300'
                    >
                      {item.tracking_code}
                    </span>
                    <span
                      dir='ltr'
                      className='px-2 py-0.5 rounded-full bg-white/10 text-[11px] font-bold text-slate-200 uppercase'
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className='text-sm font-bold text-white'>
                    من {item.pickup_address} إلى {item.dropoff_address}
                  </p>
                  <p className='text-xs text-slate-400'>
                    {item.final_price_egp || item.offered_price_egp} ج •{' '}
                    {new Date(item.created_at).toLocaleString('ar-EG')}
                  </p>
                </div>

                <div className='flex items-center gap-2 shrink-0'>
                  <Link
                    href={`/order/new?repeat=${item.id}`}
                    className='px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1'
                  >
                    <Repeat className='w-3.5 h-3.5 text-emerald-300' />
                    <span>Repeat</span>
                  </Link>
                  <Link
                    href={`/orders/${item.id}`}
                    className='px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-xs font-bold text-white inline-flex items-center gap-1'
                  >
                    <span>Open</span>
                    <ArrowLeft className='w-3.5 h-3.5' />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
