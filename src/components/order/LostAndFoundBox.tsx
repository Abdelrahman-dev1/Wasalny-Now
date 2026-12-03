'use client';

import { useState, type FormEvent } from 'react';
import { SearchCheck, CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface LostAndFoundBoxProps {
  rideId: string;
  trackingCode: string;
  reporterId: string;
  referenceTimestamp: string;
}

export default function LostAndFoundBox({
  rideId,
  trackingCode,
  reporterId,
  referenceTimestamp,
}: LostAndFoundBoxProps) {
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const elapsedMs = Date.now() - new Date(referenceTimestamp).getTime();
  const within24Hours = elapsedMs <= 24 * 60 * 60 * 1000;

  if (!within24Hours) return null;

  async function handleSendReport(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (details.trim().length < 3) return;

    setSubmitting(true);
    const supabase = createClient();
    await supabase.from('disputes').insert({
      ride_id: rideId,
      reporter_id: reporterId,
      category: 'lost_and_found',
      details_text: `[مفقودات خلال 24 ساعة - ${trackingCode}] ${details.trim()}`,
      status: 'open',
    });
    setSubmitting(false);
    setSubmitted(true);
  }

  return (
    <div className='rounded-2xl glass-panel p-5 border-amber-400/25 space-y-3'>
      <h3 className='text-sm font-extrabold text-white flex items-center gap-2'>
        <SearchCheck className='w-4 h-4 text-amber-300' />
        <span>بلاغ مفقودات خلال 24 ساعة</span>
      </h3>

      {submitted ? (
        <div className='p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs flex items-center gap-2'>
          <CheckCircle2 className='w-4 h-4 shrink-0' />
          <span>تم تسجيل بلاغ المفقودات وإرساله للمراجعة الفورية.</span>
        </div>
      ) : (
        <form
          onSubmit={handleSendReport}
          className='flex flex-col sm:flex-row gap-2'
        >
          <input
            type='text'
            required
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder='اكتب وصف الغرض المفقود (مثال: هاتف أو شنطة يد)'
            className='flex-1 px-3.5 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-xs sm:text-sm'
          />
          <button
            type='submit'
            disabled={submitting}
            className='px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer'
          >
            {submitting ? 'Sending...' : 'Report Item'}
          </button>
        </form>
      )}
    </div>
  );
}
