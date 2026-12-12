'use client';

import { useEffect, useState } from 'react';
import { Star, EyeOff, Eye, Trash2, MessageSquareReply } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface RatingAdminRow {
  id: string;
  ride_id: string;
  stars: number;
  comment: string | null;
  is_hidden?: boolean | null;
  admin_reply?: string | null;
  created_at: string;
}

export default function AdminRatingsPage() {
  const [rows, setRows] = useState<RatingAdminRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [repliesDraft, setRepliesDraft] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function loadRatings() {
    setLoading(true);
    const supabase = createClient();
    const { data } = await supabase
      .from('ratings')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    const list = (data as RatingAdminRow[]) || [];
    setRows(list);
    const nextDrafts: Record<string, string> = {};
    for (const r of list) {
      nextDrafts[r.id] = r.admin_reply || '';
    }
    setRepliesDraft(nextDrafts);
    setLoading(false);
  }

  useEffect(() => {
    loadRatings();
  }, []);

  async function handleToggleHide(row: RatingAdminRow) {
    const supabase = createClient();
    const nextHidden = !Boolean(row.is_hidden);
    const { error } = await supabase
      .from('ratings')
      .update({ is_hidden: nextHidden })
      .eq('id', row.id);

    if (!error) {
      setStatusMsg(nextHidden ? 'تم إخفاء التقييم.' : 'تم إظهار التقييم.');
      loadRatings();
    } else {
      setStatusMsg(
        'تعذر تحديث حالة الإخفاء؛ تأكد من وجود عمود is_hidden في جدول ratings.',
      );
    }
  }

  async function handleSaveReply(rowId: string) {
    const supabase = createClient();
    const replyText = (repliesDraft[rowId] || '').trim();
    const { error } = await supabase
      .from('ratings')
      .update({ admin_reply: replyText || null })
      .eq('id', rowId);

    if (!error) {
      setStatusMsg('تم حفظ رد الإدارة.');
      loadRatings();
    } else {
      setStatusMsg(
        'تعذر حفظ الرد؛ تأكد من وجود عمود admin_reply في جدول ratings.',
      );
    }
  }

  async function handleDeleteRating(rowId: string) {
    const supabase = createClient();
    const { error } = await supabase.from('ratings').delete().eq('id', rowId);
    if (!error) {
      setStatusMsg('تم حذف التقييم.');
      loadRatings();
    }
  }

  return (
    <div className='space-y-5'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div>
          <h1 className='text-xl font-extrabold text-white'>
            إدارة التقييمات والتعليقات
          </h1>
          <p className='text-xs text-slate-300'>
            مراجعة تقييمات العملاء، الرد عليها، إخفاؤها أو حذفها عند الحاجة.
          </p>
        </div>
        {statusMsg ? (
          <span className='px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs font-bold'>
            {statusMsg}
          </span>
        ) : null}
      </div>

      {loading ? (
        <div className='rounded-2xl glass-panel p-6 text-xs text-slate-300'>
          جاري تحميل التقييمات...
        </div>
      ) : rows.length === 0 ? (
        <div className='rounded-2xl glass-panel p-6 text-xs text-slate-400'>
          لا توجد تقييمات مسجلة حتى الآن.
        </div>
      ) : (
        <div className='space-y-3'>
          {rows.map((r) => (
            <div
              key={r.id}
              className='rounded-2xl glass-panel p-4 border border-slate-400/15 space-y-3 text-xs'
            >
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='flex items-center gap-2'>
                  <span className='inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 font-black'>
                    <Star className='w-3.5 h-3.5 fill-amber-400' />
                    {r.stars}/5
                  </span>
                  <span className='text-slate-400'>
                    {new Date(r.created_at).toLocaleString('ar-EG')}
                  </span>
                  {r.is_hidden ? (
                    <span className='px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-200 font-bold'>
                      مخفي
                    </span>
                  ) : null}
                </div>

                <div className='flex items-center gap-2'>
                  <button
                    type='button'
                    onClick={() => handleToggleHide(r)}
                    className='px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 font-bold inline-flex items-center gap-1 cursor-pointer'
                  >
                    {r.is_hidden ? (
                      <>
                        <Eye className='w-3.5 h-3.5 text-emerald-300' />
                        <span>إظهار</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className='w-3.5 h-3.5 text-amber-300' />
                        <span>إخفاء</span>
                      </>
                    )}
                  </button>
                  <button
                    type='button'
                    onClick={() => handleDeleteRating(r.id)}
                    className='px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 text-rose-200 font-bold inline-flex items-center gap-1 cursor-pointer'
                  >
                    <Trash2 className='w-3.5 h-3.5' />
                    <span>حذف</span>
                  </button>
                </div>
              </div>

              <p className='text-white font-semibold bg-slate-900/60 p-3 rounded-xl border border-slate-800'>
                {r.comment || 'بدون تعليق نصي'}
              </p>

              <div className='flex flex-wrap items-center gap-2'>
                <input
                  type='text'
                  value={repliesDraft[r.id] || ''}
                  onChange={(e) =>
                    setRepliesDraft((prev) => ({
                      ...prev,
                      [r.id]: e.target.value,
                    }))
                  }
                  placeholder='اكتب رد الإدارة على التقييم...'
                  className='flex-1 min-w-[200px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white'
                />
                <button
                  type='button'
                  onClick={() => handleSaveReply(r.id)}
                  className='px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer'
                >
                  <MessageSquareReply className='w-3.5 h-3.5' />
                  <span>حفظ الرد</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
