'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  MessageSquare,
  Heart,
  Reply,
  EyeOff,
  Eye,
  Trash2,
  Send,
  Edit3,
  Check,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type {
  AdCampaignRow,
  AdEngagementRow,
} from '@/lib/wasalny-ads/typesAndEngine';

interface AdEngagementsDrawerProps {
  campaign: AdCampaignRow | null;
  storeName: string;
  onClose: () => void;
  onUpdated: () => void;
}

export default function AdEngagementsDrawer({
  campaign,
  storeName,
  onClose,
  onUpdated,
}: AdEngagementsDrawerProps) {
  const [items, setItems] = useState<AdEngagementRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  async function loadEngagements(campaignId: string) {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from('ad_engagements')
        .select('*')
        .eq('campaign_id', campaignId)
        .order('created_at', { ascending: false })
        .limit(100);

      setItems((data as AdEngagementRow[]) || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!campaign) return;
    setReplyTargetId(null);
    setEditingCommentId(null);
    void loadEngagements(campaign.id);
  }, [campaign]);

  if (!campaign) return null;

  const handleSaveReply = async (id: string) => {
    setBusyId(id);
    try {
      const supabase = createClient();
      const trimmed = replyDraft.trim();
      await supabase
        .from('ad_engagements')
        .update({
          admin_reply: trimmed || null,
          admin_replied_at: trimmed ? new Date().toISOString() : null,
        })
        .eq('id', id);

      setReplyTargetId(null);
      setReplyDraft('');
      await loadEngagements(campaign.id);
      onUpdated();
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveCommentEdit = async (id: string) => {
    const trimmed = commentDraft.trim();
    if (!trimmed) return;
    setBusyId(id);
    try {
      const supabase = createClient();
      await supabase
        .from('ad_engagements')
        .update({ comment_text: trimmed })
        .eq('id', id);

      setEditingCommentId(null);
      setCommentDraft('');
      await loadEngagements(campaign.id);
      onUpdated();
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleHide = async (item: AdEngagementRow) => {
    setBusyId(item.id);
    try {
      const supabase = createClient();
      await supabase
        .from('ad_engagements')
        .update({ is_hidden: !item.is_hidden })
        .eq('id', item.id);

      await loadEngagements(campaign.id);
      onUpdated();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const supabase = createClient();
      await supabase.from('ad_engagements').delete().eq('id', id);

      await loadEngagements(campaign.id);
      onUpdated();
    } finally {
      setBusyId(null);
    }
  };

  const commentsList = items.filter((i) => i.engagement_type === 'comment');
  const likesCount = items.filter(
    (i) => i.engagement_type === 'like' && !i.is_hidden,
  ).length;

  return (
    <div className='fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end'>
      <div
        dir='rtl'
        className='w-full max-w-lg bg-slate-900 border-r border-white/15 h-full flex flex-col shadow-2xl'
      >
        {/* الهيدر */}
        <div className='px-5 py-4 bg-slate-950/80 border-b border-white/10 flex items-center justify-between gap-3'>
          <div className='min-w-0'>
            <h3 className='text-sm sm:text-base font-black text-white truncate'>
              تفاعلات وكومنتات: {campaign.title}
            </h3>
            <p className='text-xs text-slate-400 truncate'>
              {storeName} • الإعجابات: {likesCount} • التعليقات:{' '}
              {commentsList.length}
            </p>
          </div>
          <button
            type='button'
            onClick={onClose}
            className='p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer shrink-0'
          >
            <X className='w-4 h-4' />
          </button>
        </div>

        {/* المحتوى */}
        <div className='flex-1 overflow-y-auto p-4 space-y-3'>
          {loading ? (
            <p className='text-center text-xs text-slate-400 py-8'>
              جاري تحميل التفاعلات...
            </p>
          ) : commentsList.length === 0 ? (
            <div className='rounded-2xl bg-slate-950/50 border border-white/10 p-6 text-center space-y-1.5'>
              <MessageSquare className='w-6 h-6 text-slate-500 mx-auto' />
              <p className='text-xs font-bold text-slate-300'>
                لا توجد تعليقات مكتوبة على هذا الإعلان حتى الآن.
              </p>
              <p className='text-[11px] text-slate-500 inline-flex items-center gap-1 justify-center'>
                <Heart className='w-3 h-3 text-rose-400' />
                <span>إجمالي الإعجابات: {likesCount}</span>
              </p>
            </div>
          ) : (
            commentsList.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl border p-3.5 space-y-2.5 ${
                  item.is_hidden
                    ? 'bg-slate-950/40 border-rose-500/25 opacity-75'
                    : 'bg-slate-950/70 border-white/10'
                }`}
              >
                <div className='flex items-center justify-between gap-2'>
                  <div className='flex items-center gap-2'>
                    <span className='text-xs font-extrabold text-white'>
                      {item.author_name}
                    </span>
                    {item.is_hidden ? (
                      <span className='px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-200 text-[10px] font-bold'>
                        مخفي عن العامة
                      </span>
                    ) : null}
                  </div>
                  <span className='text-[10px] text-slate-400'>
                    {new Date(item.created_at).toLocaleString('ar-EG')}
                  </span>
                </div>

                {/* نص التعليق أو تعديله */}
                {editingCommentId === item.id ? (
                  <div className='flex items-center gap-2'>
                    <input
                      type='text'
                      value={commentDraft}
                      onChange={(e) => setCommentDraft(e.target.value)}
                      className='flex-1 px-3 py-1.5 rounded-xl bg-slate-900 border border-blue-500/40 text-xs text-white'
                    />
                    <button
                      type='button'
                      disabled={busyId === item.id}
                      onClick={() => void handleSaveCommentEdit(item.id)}
                      className='p-1.5 rounded-xl bg-emerald-600 text-white cursor-pointer'
                    >
                      <Check className='w-3.5 h-3.5' />
                    </button>
                  </div>
                ) : (
                  <p className='text-xs text-slate-200 leading-relaxed'>
                    {item.comment_text}
                  </p>
                )}

                {/* رد الإدارة الحالي إن وجد */}
                {item.admin_reply ? (
                  <div className='rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-2.5 text-xs space-y-0.5'>
                    <span className='text-[10px] font-extrabold text-emerald-300 block'>
                      رد الإدارة / وصلني ناو:
                    </span>
                    <p className='text-emerald-100'>{item.admin_reply}</p>
                  </div>
                ) : null}

                {/* خانة كتابة أو تعديل رد الأدمن */}
                {replyTargetId === item.id ? (
                  <div className='flex items-center gap-2 pt-1'>
                    <input
                      type='text'
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder='اكتب رد الإدارة أو التاجر...'
                      className='flex-1 px-3 py-1.5 rounded-xl bg-slate-900 border border-emerald-500/40 text-xs text-white'
                    />
                    <button
                      type='button'
                      disabled={busyId === item.id}
                      onClick={() => void handleSaveReply(item.id)}
                      className='px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer'
                    >
                      <Send className='w-3 h-3' />
                      <span>حفظ</span>
                    </button>
                  </div>
                ) : null}

                {/* أزرار التحكم */}
                <div className='pt-1.5 border-t border-white/[0.06] flex flex-wrap items-center gap-2'>
                  <button
                    type='button'
                    onClick={() => {
                      setReplyTargetId(
                        replyTargetId === item.id ? null : item.id,
                      );
                      setReplyDraft(item.admin_reply || '');
                    }}
                    className='px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer'
                  >
                    <Reply className='w-3 h-3' />
                    <span>{item.admin_reply ? 'تعديل الرد' : 'رد'}</span>
                  </button>

                  <button
                    type='button'
                    onClick={() => {
                      setEditingCommentId(
                        editingCommentId === item.id ? null : item.id,
                      );
                      setCommentDraft(item.comment_text || '');
                    }}
                    className='px-2.5 py-1 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 text-blue-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer'
                  >
                    <Edit3 className='w-3 h-3' />
                    <span>تعديل</span>
                  </button>

                  <button
                    type='button'
                    disabled={busyId === item.id}
                    onClick={() => void handleToggleHide(item)}
                    className='px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer'
                  >
                    {item.is_hidden ? (
                      <>
                        <Eye className='w-3 h-3' />
                        <span>إظهار</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className='w-3 h-3' />
                        <span>إخفاء</span>
                      </>
                    )}
                  </button>

                  <button
                    type='button'
                    disabled={busyId === item.id}
                    onClick={() => void handleDelete(item.id)}
                    className='px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer'
                  >
                    <Trash2 className='w-3 h-3' />
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
