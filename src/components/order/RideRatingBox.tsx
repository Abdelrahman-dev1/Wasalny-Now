'use client';

import { useState } from 'react';
import { Star, Heart, CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface RideRatingBoxProps {
  rideId: string;
  customerId: string;
  driverId: string;
  driverName: string;
}

export default function RideRatingBox({
  rideId,
  customerId,
  driverId,
  driverName,
}: RideRatingBoxProps) {
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savedRating, setSavedRating] = useState(false);
  const [savedFavorite, setSavedFavorite] = useState(false);

  async function handleSubmitRating() {
    setSubmitting(true);
    const supabase = createClient();

    await supabase.from('reviews').insert({
      ride_id: rideId,
      reviewer_id: customerId,
      reviewee_id: driverId,
      stars,
      comment: comment.trim() || null,
    });

    const { data: allReviews } = await supabase
      .from('reviews')
      .select('stars')
      .eq('reviewee_id', driverId);

    if (allReviews && allReviews.length > 0) {
      const avg =
        allReviews.reduce((acc, r) => acc + Number(r.stars || 5), 0) /
        allReviews.length;
      await supabase
        .from('drivers')
        .update({ rating_avg: Number(avg.toFixed(2)) })
        .eq('id', driverId);
    }

    setSubmitting(false);
    setSavedRating(true);
  }

  async function handleSaveFavorite() {
    const supabase = createClient();
    await supabase
      .from('favorite_drivers')
      .upsert(
        { customer_id: customerId, driver_id: driverId },
        { onConflict: 'customer_id,driver_id' },
      );
    setSavedFavorite(true);
  }

  return (
    <div className='rounded-2xl glass-panel p-5 border-purple-400/25 space-y-4'>
      <div className='flex items-center justify-between gap-2'>
        <h3 className='text-sm font-extrabold text-white'>
          تقييم تجربة الرحلة مع {driverName}
        </h3>

        <button
          type='button'
          onClick={handleSaveFavorite}
          disabled={savedFavorite}
          className='px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer'
        >
          <Heart
            className={`w-3.5 h-3.5 ${savedFavorite ? 'fill-rose-400 text-rose-400' : ''}`}
          />
          <span>{savedFavorite ? 'Favorite Saved' : 'Save Favorite'}</span>
        </button>
      </div>

      {savedRating ? (
        <div className='p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs flex items-center gap-2'>
          <CheckCircle2 className='w-4 h-4 shrink-0' />
          <span>شكراً لتقييمك؛ تم تسجيل رأيك بنجاح.</span>
        </div>
      ) : (
        <div className='space-y-3'>
          <div className='flex items-center gap-1.5'>
            {[1, 2, 3, 4, 5].map((num) => (
              <button
                key={num}
                type='button'
                onClick={() => setStars(num)}
                className='p-1.5 rounded-lg bg-slate-900/60 hover:bg-slate-800 cursor-pointer'
              >
                <Star
                  className={`w-5 h-5 ${
                    num <= stars
                      ? 'text-amber-400 fill-amber-400'
                      : 'text-slate-500'
                  }`}
                />
              </button>
            ))}
          </div>

          <input
            type='text'
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder='ملاحظة سريعة عن الالتزام أو المعاملة (اختياري)'
            className='w-full px-3.5 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-xs sm:text-sm'
          />

          <button
            type='button'
            disabled={submitting}
            onClick={handleSubmitRating}
            className='px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold cursor-pointer'
          >
            {submitting ? 'Submitting...' : 'Submit Rating'}
          </button>
        </div>
      )}
    </div>
  );
}
