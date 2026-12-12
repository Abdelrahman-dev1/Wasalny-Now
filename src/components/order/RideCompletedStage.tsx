'use client';

import { Star, ThumbsUp } from 'lucide-react';
import CompletionRewardsBox from '@/components/order/CompletionRewardsBox';

interface RideCompletedStageProps {
  userId: string;
  villageId: string;
  isOwner: boolean;
  isAssignedDriver: boolean;
  driverName: string;
  ratingScore: number;
  ratingTags: string[];
  ratingComment: string;
  ratingSaved: boolean;
  submittingRating: boolean;
  driverNoteInput: string;
  driverNoteSaved: boolean;
  savingNote: boolean;
  onChangeRatingScore: (n: number) => void;
  onToggleRatingTag: (tag: string) => void;
  onChangeRatingComment: (val: string) => void;
  onSubmitRating: (e: React.FormEvent) => void;
  onChangeDriverNote: (val: string) => void;
  onSaveDriverNote: (e: React.FormEvent) => void;
}

const RATING_TAGS = ['سريع', 'تعامل راقي', 'مواعيد مضبوطة', 'أمانة سليمة'];

export default function RideCompletedStage({
  userId,
  villageId,
  isOwner,
  isAssignedDriver,
  driverName,
  ratingScore,
  ratingTags,
  ratingComment,
  ratingSaved,
  submittingRating,
  driverNoteInput,
  driverNoteSaved,
  savingNote,
  onChangeRatingScore,
  onToggleRatingTag,
  onChangeRatingComment,
  onSubmitRating,
  onChangeDriverNote,
  onSaveDriverNote,
}: RideCompletedStageProps) {
  return (
    <div className='space-y-4'>
      {isOwner ? (
        <>
          <CompletionRewardsBox userId={userId} villageId={villageId} />

          <div className='rounded-2xl glass-panel p-5 border-purple-400/30 space-y-3'>
            <div className='flex items-center justify-between'>
              <h3 className='text-sm font-extrabold text-white'>
                تقييم السائق ({driverName})
              </h3>
              {ratingSaved ? (
                <span className='inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300'>
                  <ThumbsUp className='w-3.5 h-3.5' /> تم التقييم
                </span>
              ) : null}
            </div>

            {ratingSaved ? (
              <p className='text-xs text-slate-200'>
                تقييمك: <strong>{ratingScore}/5</strong>{' '}
                {ratingComment ? `— “${ratingComment}”` : ''}
              </p>
            ) : (
              <form onSubmit={onSubmitRating} className='space-y-3'>
                <div className='flex items-center gap-2'>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type='button'
                      onClick={() => onChangeRatingScore(star)}
                      className='p-1.5 rounded-xl bg-slate-900/70 border border-slate-700 cursor-pointer'
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= ratingScore
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-600'
                        }`}
                      />
                    </button>
                  ))}
                </div>

                <div className='flex flex-wrap gap-1.5'>
                  {RATING_TAGS.map((tag) => {
                    const active = ratingTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type='button'
                        onClick={() => onToggleRatingTag(tag)}
                        className={`px-3 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
                          active
                            ? 'bg-purple-600/30 border-purple-400 text-white'
                            : 'bg-slate-900/60 border-slate-700 text-slate-300'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>

                <input
                  type='text'
                  value={ratingComment}
                  onChange={(e) => onChangeRatingComment(e.target.value)}
                  placeholder='اكتب رأيك أو أي ملاحظة بحرية...'
                  className='w-full px-3.5 py-2 rounded-xl bg-slate-900/75 border border-slate-700 text-xs text-white'
                />

                <button
                  type='submit'
                  disabled={submittingRating}
                  className='px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold cursor-pointer'
                >
                  {submittingRating
                    ? 'جاري الإرسال...'
                    : `إرسال التقييم (${ratingScore}/5)`}
                </button>
              </form>
            )}
          </div>
        </>
      ) : null}

      {isAssignedDriver ? (
        <div className='rounded-2xl glass-panel p-5 border-blue-400/30 space-y-3'>
          <h3 className='text-sm font-extrabold text-white'>
            ملاحظة أو تعليق السائق على المشوار
          </h3>
          {driverNoteSaved ? (
            <p className='text-xs text-emerald-300 font-bold'>
              تم حفظ ملاحظتك: “{driverNoteInput}”
            </p>
          ) : (
            <form onSubmit={onSaveDriverNote} className='space-y-2.5'>
              <input
                type='text'
                value={driverNoteInput}
                onChange={(e) => onChangeDriverNote(e.target.value)}
                placeholder='لو في ملاحظة أو تعليق حابب يظهر للإدارة...'
                className='w-full px-3.5 py-2 rounded-xl bg-slate-900/75 border border-slate-700 text-xs text-white'
              />
              <button
                type='submit'
                disabled={savingNote}
                className='px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer'
              >
                {savingNote ? 'جاري الحفظ...' : 'حفظ ملاحظة السائق'}
              </button>
            </form>
          )}
        </div>
      ) : null}
    </div>
  );
}
