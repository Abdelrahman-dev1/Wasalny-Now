'use client';
import { createPortal } from 'react-dom';

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ChevronRight,
  ChevronLeft,
  Eye,
  EyeOff,
  Heart,
  MessageSquare,
  Phone,
  MessageCircle,
  MapPin,
  Globe,
  Pause,
  Play,
  Send,
  X,
  Zap,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type {
  AdCampaignRow,
  AdEngagementRow,
  AdMerchantSubRow,
  AdPlacementKey,
} from '@/lib/wasalny-ads/typesAndEngine';
import {
  buildCustomerWhatsappUrl,
  isCampaignDeliverableNow,
} from '@/lib/wasalny-ads/typesAndEngine';
import Image from 'next/image';

interface UnifiedAdBannerProps {
  placement: AdPlacementKey;
  maxItems?: number;
  className?: string;
}

interface FeedAdItem {
  campaign: AdCampaignRow;
  sub: AdMerchantSubRow;
}

// مدة عرض الصورة الواحدة: 2 ثانية فقط لسرعة عرض الإعلانات وتجنب الملل
const SLIDE_DURATION_MS = 2000;
const TICK_MS = 50;

export default function UnifiedAdBanner({
  placement,
  maxItems = 12,
  className = '',
}: UnifiedAdBannerProps) {
  // ==========
  // ==========
  // ==========
  // ==========
  const campaignTouchRef = useRef<{
    id: string;
    startX: number | null;
    didSwipe: boolean;
  } | null>(null);
  // ==========
  // ==========
  // ==========
  // ==========
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (
    e: React.TouchEvent<HTMLDivElement>,
    total: number,
    setIdx: React.Dispatch<React.SetStateAction<number>>,
  ) => {
    if (
      touchStartX.current === null ||
      touchStartY.current === null ||
      total <= 1
    )
      return;

    const dx = e.changedTouches[0].clientX - touchStartX.current;
    const dy = e.changedTouches[0].clientY - touchStartY.current;

    touchStartX.current = null;
    touchStartY.current = null;

    // تجاهل لو السحب رأسي أو مسافة صغيرة
    if (Math.abs(dx) < 40 || Math.abs(dy) > Math.abs(dx)) return;

    if (dx < 0) {
      // سحب شمال -> الصورة التالية
      setIdx((prev) => (prev + 1) % total);
    } else {
      // سحب يمين -> الصورة السابقة
      setIdx((prev) => (prev - 1 + total) % total);
    }
  };
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  const [items, setItems] = useState<FeedAdItem[]>([]);
  const [hiddenCampaignIds, setHiddenCampaignIds] = useState<string[]>([]);
  const [hideAllAds, setHideAllAds] = useState<boolean>(false);
  const [showHideAllModal, setShowHideAllModal] = useState<boolean>(false);

  const [activeAdIdx, setActiveAdIdx] = useState<number>(0);
  const [imgIdx, setImgIdx] = useState<number>(0);
  const [pausedImages, setPausedImages] = useState<boolean>(false);
  const [isCardHovered, setIsCardHovered] = useState<boolean>(false);
  const [isTouchingImg, setIsTouchingImg] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);

  // موديل معاينة الصور فقط
  const [previewOpen, setPreviewOpen] = useState<boolean>(false);
  const [previewIdx, setPreviewIdx] = useState<number>(0);

  // أيقونات فتح وغلق النصوص الطويلة
  const [expandedTitle, setExpandedTitle] = useState<boolean>(false);
  const [expandedBody, setExpandedBody] = useState<boolean>(false);

  // تتبع اللمس للتنقل بين الصور بسهولة
  const touchStartXRef = useRef<number | null>(null);

  // حالة التفاعل والكومنتات
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [commentsOpen, setCommentsOpen] = useState<boolean>(false);
  const [commentsList, setCommentsList] = useState<AdEngagementRow[]>([]);
  const [loadingComments, setLoadingComments] = useState<boolean>(false);
  const [authorName, setAuthorName] = useState<string>('');
  const [commentInput, setCommentInput] = useState<string>('');
  const [sendingComment, setSendingComment] = useState<boolean>(false);

  const viewedOnceRef = useRef<Set<string>>(new Set());

  const loadDeliverableAds = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const now = new Date();

      const [campRes, subRes] = await Promise.all([
        supabase
          .from('ad_campaigns')
          .select('*')
          .eq('is_active', true)
          .eq('is_paused_manual', false)
          .eq('is_archived', false)
          .order('display_order', { ascending: true })
          .order('created_at', { ascending: true })
          .limit(40),
        supabase
          .from('ad_merchants_subs')
          .select('*')
          .in('subscription_status', ['active', 'expiring_soon']),
      ]);

      if (campRes.error || subRes.error) {
        setItems([]);
        return;
      }

      const subMap = new Map<string, AdMerchantSubRow>();
      for (const s of (subRes.data as AdMerchantSubRow[]) || []) {
        subMap.set(s.id, s);
      }

      const matched: FeedAdItem[] = [];
      for (const c of (campRes.data as AdCampaignRow[]) || []) {
        const sub = subMap.get(c.subscription_id);
        const places = Array.isArray(c.placements) ? c.placements : [];
        if (!places.includes(placement)) continue;
        if (!isCampaignDeliverableNow(c, sub, now).deliverable) continue;
        if (sub) matched.push({ campaign: c, sub });
        if (matched.length >= maxItems) break;
      }

      setItems(matched);
    } finally {
      setLoading(false);
    }
  }, [placement, maxItems]);
  // =============
  // =============
  // =============
  // =============
  // =============
  // =============
  // =============
  // =============
  useEffect(() => {
    void loadDeliverableAds();
  }, [loadDeliverableAds]);

  const visibleItems = useMemo(
    () => items.filter((it) => !hiddenCampaignIds.includes(it.campaign.id)),
    [items, hiddenCampaignIds],
  );

  const itemsCount = visibleItems.length;

  useEffect(() => {
    if (itemsCount === 0) {
      setActiveAdIdx(0);
      setImgIdx(0);
      setProgress(0);
      setCommentsOpen(false);
      return;
    }
    if (activeAdIdx >= itemsCount) {
      setActiveAdIdx(0);
      setImgIdx(0);
      setProgress(0);
      setCommentsOpen(false);
    }
  }, [itemsCount, activeAdIdx]);
  // =============
  // =============
  // =============
  // =============
  // =============
  // =============

  const currentItem = visibleItems[activeAdIdx] || null;
  const images = useMemo(
    () =>
      currentItem && Array.isArray(currentItem.campaign.images)
        ? currentItem.campaign.images
        : [],
    [currentItem],
  );
  const imagesCount = images.length;

  useEffect(() => {
    if (imgIdx >= imagesCount) {
      setImgIdx(0);
      setProgress(0);
    }
  }, [imagesCount, imgIdx]);

  // تصفير حالة التوسيع والموديل عند تغيير الإعلان
  // تصفير حالة التوسيع والموديل عند تغيير الإعلان
  useEffect(() => {
    setExpandedTitle(false);
    setExpandedBody(false);
    setPreviewOpen(false);
    setPreviewIdx(0);
    setCommentsOpen(false);
  }, [activeAdIdx, currentItem?.campaign.id]);

  // تسجيل مشاهدة مرة واحدة لكل إعلان في الجلسة
  useEffect(() => {
    if (!currentItem || hideAllAds) return;
    const cid = currentItem.campaign.id;
    if (viewedOnceRef.current.has(cid)) return;
    viewedOnceRef.current.add(cid);

    const supabase = createClient();
    void supabase.rpc('fn_ad_increment_metric', {
      p_campaign_id: cid,
      p_metric: 'view',
    });
  }, [currentItem, hideAllAds]);

  const goNextAd = useCallback(() => {
    setProgress(0);
    setImgIdx(0);
    setCommentsOpen(false);
    if (itemsCount > 1) {
      setActiveAdIdx((prev) => (prev + 1) % itemsCount);
    }
  }, [itemsCount]);

  const goPrevAd = useCallback(() => {
    setProgress(0);
    setImgIdx(0);
    setCommentsOpen(false);
    if (itemsCount > 1) {
      setActiveAdIdx((prev) => (prev - 1 + itemsCount) % itemsCount);
    }
  }, [itemsCount]);
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  // ====================
  const totalSlides = Math.max(imagesCount, 1);
  const totalAdDurationMs = totalSlides * 2000;

  const goNextImg = useCallback(() => {
    setProgress(0);
    if (imagesCount > 1 && imgIdx + 1 < imagesCount) {
      setImgIdx((prev) => prev + 1);
      return;
    }
    setImgIdx(0);
    setCommentsOpen(false);
    if (itemsCount > 1) {
      setActiveAdIdx((prev) => (prev + 1) % itemsCount);
    }
  }, [imagesCount, imgIdx, itemsCount]);

  const goPrevImg = useCallback(() => {
    setProgress(0);
    if (imagesCount > 1) {
      setImgIdx((prev) => (prev - 1 + imagesCount) % imagesCount);
      return;
    }
    setImgIdx(0);
    setCommentsOpen(false);
    if (itemsCount > 1) {
      setActiveAdIdx((prev) => (prev - 1 + itemsCount) % itemsCount);
    }
  }, [imagesCount, itemsCount]);
  // ==
  // ==
  // ==
  // ==
  useEffect(() => {
    if (
      loading ||
      hideAllAds ||
      pausedImages ||
      commentsOpen ||
      showHideAllModal ||
      previewOpen ||
      !currentItem ||
      (imagesCount <= 1 && itemsCount <= 1)
    ) {
      return;
    }
    // =============
    // =============
    // =============
    // =============
    // =============
    // =============
    const startedAtRef = { current: Date.now() };
    let switchedAd = false;

    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) {
        startedAtRef.current = Date.now();
        return;
      }

      const elapsed = Date.now() - startedAtRef.current;
      const pct = Math.min(100, (elapsed / totalAdDurationMs) * 100);
      setProgress(pct);

      if (imagesCount > 1) {
        const computedIdx = Math.min(
          imagesCount - 1,
          Math.floor((pct / 100) * imagesCount),
        );
        setImgIdx((curr) => (curr === computedIdx ? curr : computedIdx));
      }

      if (elapsed >= totalAdDurationMs && !switchedAd) {
        switchedAd = true;
        startedAtRef.current = Date.now();
        setProgress(0);
        setImgIdx(0);
        setCommentsOpen(false);
        if (itemsCount > 1) {
          setActiveAdIdx((prevAd) => (prevAd + 1) % itemsCount);
        }
      }
    }, 50);

    return () => window.clearInterval(timer);
  }, [
    loading,
    hideAllAds,
    pausedImages,
    commentsOpen,
    showHideAllModal,
    previewOpen,
    currentItem?.campaign.id,
    imagesCount,
    itemsCount,
    totalAdDurationMs,
  ]);

  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  const loadCommentsForCampaign = async (campaignId: string) => {
    setLoadingComments(true);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from('ad_engagements')
        .select('*')
        .eq('campaign_id', campaignId)
        .eq('engagement_type', 'comment')
        .eq('is_hidden', false)
        .order('created_at', { ascending: false })
        .limit(40);

      setCommentsList((data as AdEngagementRow[]) || []);
    } finally {
      setLoadingComments(false);
    }
  };

  const handleToggleCommentsDrawer = async () => {
    if (!currentItem) return;
    const nextState = !commentsOpen;
    setCommentsOpen(nextState);
    if (nextState) {
      await loadCommentsForCampaign(currentItem.campaign.id);
    }
  };

  const handleToggleLike = async () => {
    if (!currentItem) return;
    const cid = currentItem.campaign.id;
    if (likedIds.includes(cid)) return;

    setLikedIds((prev) => [...prev, cid]);
    setItems((prev) =>
      prev.map((it) =>
        it.campaign.id === cid
          ? {
              ...it,
              campaign: {
                ...it.campaign,
                likes_count: Number(it.campaign.likes_count || 0) + 1,
              },
            }
          : it,
      ),
    );

    const supabase = createClient();
    await supabase.from('ad_engagements').insert({
      campaign_id: cid,
      engagement_type: 'like',
      author_name: 'زائر وصلني ناو',
      is_hidden: false,
    });
  };

  const handleSubmitComment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!currentItem) return;
    const trimmed = commentInput.trim();
    if (!trimmed) return;

    setSendingComment(true);
    try {
      const supabase = createClient();
      const cid = currentItem.campaign.id;
      const finalAuthor = authorName.trim() || 'زائر وصلني ناو';

      const { error } = await supabase.from('ad_engagements').insert({
        campaign_id: cid,
        engagement_type: 'comment',
        author_name: finalAuthor,
        comment_text: trimmed,
        is_hidden: false,
      });

      if (!error) {
        setCommentInput('');
        setItems((prev) =>
          prev.map((it) =>
            it.campaign.id === cid
              ? {
                  ...it,
                  campaign: {
                    ...it.campaign,
                    comments_count: Number(it.campaign.comments_count || 0) + 1,
                  },
                }
              : it,
          ),
        );
        await loadCommentsForCampaign(cid);
      }
    } finally {
      setSendingComment(false);
    }
  };

  const handleTrackContactClick = async () => {
    if (!currentItem) return;
    const supabase = createClient();
    await supabase.rpc('fn_ad_increment_metric', {
      p_campaign_id: currentItem.campaign.id,
      p_metric: 'click',
    });
  };

  if (hideAllAds) return null;

  // لودينج خفيف جداً في نفس تقسيم 55% / 45%
  if (loading) {
    return (
      <section
        dir='rtl'
        aria-label='جاري تحميل الإعلانات'
        className={`relative rounded-2xl bg-slate-900/90 border border-cyan-400/15 overflow-hidden shadow-lg max-w-full ${className}`}
      >
        <div className='w-full flex flex-row items-stretch min-h-[145px] sm:min-h-[165px]'>
          <div className='w-[55%] p-2 bg-slate-950/75 border-l border-white/[0.06] flex flex-col justify-between gap-2'>
            <div className='h-2 w-12 rounded bg-cyan-400/10 animate-pulse' />
            <div className='flex-1 rounded-xl bg-slate-800/75 animate-pulse' />
            <div className='h-1 w-full rounded bg-slate-800' />
          </div>
          <div className='w-[45%] p-2 bg-slate-900/85 flex flex-col justify-between gap-2'>
            <div className='space-y-1.5'>
              <div className='h-2 w-10 rounded bg-teal-400/10 animate-pulse' />
              <div className='h-2.5 w-4/5 rounded bg-slate-800/80 animate-pulse' />
              <div className='h-2 w-full rounded bg-slate-800/60 animate-pulse' />
            </div>
            <div className='h-4 w-full rounded bg-slate-800/70 animate-pulse' />
          </div>
        </div>
      </section>
    );
  }

  if (!currentItem) return null;

  const { campaign, sub } = currentItem;
  const activeImage = images[imgIdx] || images[0] || null;
  const waUrl = buildCustomerWhatsappUrl(campaign, sub);
  const isLiked = likedIds.includes(campaign.id);

  const isLongTitle = (campaign.title?.length ?? 0) > 38;
  const isLongBody = (campaign.hook_body?.length ?? 0) > 85;
const previewSrc = images[previewIdx]?.url || activeImage?.url || '';
  // =================================
  return (
    <section
      dir='rtl'
      aria-label='إعلانات ورعاة وصلني ناو'
      onMouseEnter={() => setIsCardHovered(true)}
      onMouseLeave={() => setIsCardHovered(false)}
      className={`relative rounded-2xl bg-slate-900/95 backdrop-blur-md border border-cyan-400/15 overflow-hidden shadow-xl max-w-full ${className}`}
    >
      {/* الشريط العلوي المدمج */}
      <div className='px-2 sm:px-3 py-1.5 bg-slate-950/90 border-b border-white/[0.08] flex items-center justify-between gap-1.5 min-w-0'>
        <div className='flex items-center gap-1.5 min-w-0'>
          <span
            className={`px-1.5 py-0.5 rounded-full border text-[7px] sm:text-[8px] font-extrabold shrink-0 whitespace-nowrap leading-none ${
              sub.plan_tier === 'vip'
                ? 'bg-amber-400/12 border-amber-300/25 text-amber-200'
                : 'bg-emerald-500/12 border-emerald-400/25 text-emerald-300/95'
            }`}
          >
            {sub.plan_tier === 'vip' ? 'راعي' : 'إعلان'}
          </span>

          <span className='font-bold text-cyan-200/90 text-[7.5px] sm:text-[8.5px] shrink-0 whitespace-nowrap leading-none tabular-nums'>
            معروض {activeAdIdx + 1} من {itemsCount}
          </span>

          {itemsCount > 1 ? (
            // ====
            // ====
            // ====
            // ====
            // ====
            // ====
            <div className='flex items-center gap-1 sm:gap-0.5 shrink-0'>
              <button
                type='button'
                onClick={goPrevAd}
                title='الإعلان السابق'
                aria-label='الإعلان السابق'
                className='p-1.5 sm:p-1 rounded-md bg-white/[0.05] hover:bg-white/[0.12] text-slate-200 cursor-pointer active:scale-95 transition shrink-0'
              >
                <ChevronRight className='w-3.5 h-3.5 sm:w-3 sm:h-3' />
              </button>

              <button
                type='button'
                onClick={() => setPausedImages((p) => !p)}
                title={
                  pausedImages
                    ? 'تشغيل التبديل التلقائي'
                    : 'إيقاف التبديل التلقائي'
                }
                aria-label={
                  pausedImages
                    ? 'تشغيل التبديل التلقائي'
                    : 'إيقاف التبديل التلقائي'
                }
                className='p-1.5 sm:p-1 rounded-md bg-white/[0.05] hover:bg-white/[0.12] text-emerald-300/90 cursor-pointer active:scale-95 transition shrink-0'
              >
                {pausedImages ? (
                  <Play className='w-3.5 h-3.5 sm:w-3 sm:h-3' />
                ) : (
                  <Pause className='w-3.5 h-3.5 sm:w-3 sm:h-3' />
                )}
              </button>

              <button
                type='button'
                onClick={goNextAd}
                title='الإعلان التالي'
                aria-label='الإعلان التالي'
                className='p-1.5 sm:p-1 rounded-md bg-white/[0.05] hover:bg-white/[0.12] text-slate-200 cursor-pointer active:scale-95 transition shrink-0'
              >
                <ChevronLeft className='w-3.5 h-3.5 sm:w-3 sm:h-3' />
              </button>
            </div>
          ) : // ====
          // ====
          // ====
          // ====
          // ====
          // ====
          // ====
          // ====
          null}
        </div>

        <div className='flex items-center gap-1 shrink-0'>
          <button
            type='button'
            onClick={() => {
              setHiddenCampaignIds((prev) => [...prev, campaign.id]);
              setImgIdx(0);
              setProgress(0);
              setCommentsOpen(false);
            }}
            title='إخفاء هذا الإعلان فقط'
            className='px-1.5 py-1 rounded-md bg-white/[0.05] hover:bg-white/[0.11] text-slate-300 inline-flex items-center gap-1 text-[7px] sm:text-[8px] font-bold cursor-pointer active:scale-95 transition shrink-0 whitespace-nowrap leading-none'
          >
            <EyeOff className='w-2.5 h-2.5 text-slate-400 shrink-0' />
            <span>
              إخفاء<span className='hidden sm:inline'> الإعلان</span>
            </span>
          </button>

          <span className='h-3 w-px bg-white/10 shrink-0' />

          <button
            type='button'
            onClick={() => setShowHideAllModal(true)}
            title='إخفاء جميع الإعلانات'
            className='px-1.5 py-1 rounded-md bg-rose-500/12 hover:bg-rose-500/20 border border-rose-500/20 text-rose-200/90 text-[7px] sm:text-[8px] font-extrabold cursor-pointer active:scale-95 transition shrink-0 whitespace-nowrap leading-none'
          >
            إخفاء الكل
          </button>
        </div>
      </div>

      {/* جسم الإعلان: الصورة 55% والنصوص 45% */}
      <div className='w-full flex flex-row items-stretch min-h-[150px] sm:min-h-[170px] min-w-0 overflow-hidden'>
        {/* عمود الصورة (55%) */}
        {activeImage ? (
          <div
            onTouchStart={(e) => {
              setIsTouchingImg(true);
              touchStartXRef.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartXRef.current !== null) {
                const endX =
                  e.changedTouches[0]?.clientX ?? touchStartXRef.current;
                const diff = endX - touchStartXRef.current;
                if (Math.abs(diff) > 35) {
                  if (diff > 0) goPrevImg();
                  else goNextImg();
                }
                touchStartXRef.current = null;
              }
              setIsTouchingImg(false);
            }}
            className='relative w-[55%] shrink-0 self-stretch min-w-0 bg-gradient-to-b from-slate-950 via-slate-900/95 to-slate-950 border-l border-cyan-400/10 select-none overflow-hidden flex flex-col justify-between p-1.5'
          >
            {/* شريط علوي خفيف داخل الصورة */}
            <div className='relative z-20 flex items-center justify-between gap-1 min-w-0'>
              {sub.store_name ? (
                <span className='px-1.5 py-0.5 rounded-md bg-cyan-950/85 border border-cyan-400/20 text-cyan-200 text-[6.5px] sm:text-[7.5px] font-bold leading-none truncate min-w-0'>
                  {sub.store_name}
                </span>
              ) : (
                <span className='w-1 shrink-0' />
              )}

              {imagesCount > 1 ? (
                <span className='px-1.5 py-0.5 rounded-md bg-slate-900/90 border border-white/10 text-amber-200/90 text-[6.5px] sm:text-[7.5px] font-bold shrink-0 whitespace-nowrap leading-none tabular-nums'>
                  {imgIdx + 1}/{imagesCount}
                </span>
              ) : null}
            </div>
            {/* ============= */}
            {/* ============= */}
            {/* ============= */}
            {/* ============= */}
            {/* ============= */}
            {/* ============= */}
            {/* ============= */}
            {/* ============= */}
            {/* ============= */}
            {/* مساحة الصورة بدون قص */}
            <div
              onTouchStart={(e) => {
                e.stopPropagation();
                setIsTouchingImg(true);
                campaignTouchRef.current = {
                  id: campaign.id,
                  startX: e.touches[0]?.clientX ?? null,
                  didSwipe: false,
                };
              }}
              onTouchMove={(e) => {
                const state = campaignTouchRef.current;
                if (!state || state.id !== campaign.id || state.startX === null)
                  return;
                const currentX = e.touches[0]?.clientX ?? state.startX;
                if (Math.abs(currentX - state.startX) > 12) {
                  state.didSwipe = true;
                }
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                setIsTouchingImg(false);
                const state = campaignTouchRef.current;
                if (!state || state.id !== campaign.id || state.startX === null)
                  return;
                const endX = e.changedTouches[0]?.clientX ?? state.startX;
                const diff = endX - state.startX;
                const imgsTotal =
                  (campaign as { images?: unknown[] }).images?.length ?? 0;

                if (Math.abs(diff) > 30 && imgsTotal > 1) {
                  state.didSwipe = true;
                  setImgIdx((prev) =>
                    diff > 0
                      ? (prev - 1 + imgsTotal) % imgsTotal
                      : (prev + 1) % imgsTotal,
                  );
                }
                state.startX = null;
              }}
              onTouchCancel={() => {
                setIsTouchingImg(false);
                if (campaignTouchRef.current) {
                  campaignTouchRef.current.startX = null;
                }
              }}
              className='relative flex-1 w-full min-h-[98px] sm:min-h-[114px] my-1 overflow-hidden rounded-xl bg-slate-900/55 border border-white/[0.05] touch-pan-y select-none'
            >
              <Image
                key={`${campaign.id}-${imgIdx}`}
                src={activeImage.url}
                alt={campaign.title}
                fill
                loading={activeAdIdx === 0 && imgIdx === 0 ? 'eager' : 'lazy'}
                sizes='(max-width: 640px) 55vw, (max-width: 1024px) 28vw, 320px'
                draggable={false}
                className='object-contain p-1 motion-reduce:transition-none select-none'
              />
              {/* === */}
              {/* === */}
              {/* === */}
              {/* === */}
              {/* طبقة فتح الموديل تغطي المساحة بالكامل (بما فيها المنتصف) */}
              <button
                type='button'
                onClick={(e) => {
                  e.stopPropagation();
                  setPreviewIdx(imgIdx);
                  setPreviewOpen(true);
                }}
                aria-label='تكبير الصورة'
                className='absolute inset-0 z-10 w-full h-full cursor-zoom-in bg-transparent focus:outline-none'
              />
              {/* === */}
              {/* === */}
              {/* === */}
              {/* === */}
              {/* === */}
              {/* === */}
              {imagesCount > 1 ? (
                <div className='pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center justify-between z-20 px-1'>
                  <button
                    type='button'
                    onClick={(e) => {
                      e.stopPropagation();
                      goPrevImg();
                    }}
                    aria-label='الصورة السابقة'
                    className='pointer-events-auto p-1 rounded-full bg-slate-950/75 hover:bg-slate-900 border border-cyan-300/20 text-cyan-200 active:scale-95 transition cursor-pointer'
                  >
                    <ChevronRight className='w-3 h-3 stroke-[2.2]' />
                  </button>

                  <button
                    type='button'
                    onClick={(e) => {
                      e.stopPropagation();
                      goNextImg();
                    }}
                    aria-label='الصورة التالية'
                    className='pointer-events-auto p-1 rounded-full bg-slate-950/75 hover:bg-slate-900 border border-cyan-300/20 text-cyan-200 active:scale-95 transition cursor-pointer'
                  >
                    <ChevronLeft className='w-3 h-3 stroke-[2.2]' />
                  </button>
                </div>
              ) : null}
              {/* ==== */}
              {/* ==== */}
              {/* ==== */}
              {/* ==== */}
              {/* ==== */}
              {/* ==== */}
              {/* ==== */}
              {/* ==== */}
            </div>
            {/* ============= */}
            {/* ============= */}
            {/* ============= */}
            {/* مؤشر النقاط + شريط التقدم المتزامن (2 ثانية لكل صورة) */}
            {imagesCount > 1 || itemsCount > 1 ? (
              <div className='relative z-20 space-y-1 pt-0.5'>
                {imagesCount > 1 ? (
                  <div className='flex items-center justify-center gap-1'>
                    {images.map((_, idx) => (
                      <button
                        key={idx}
                        type='button'
                        onClick={() => {
                          setImgIdx(idx);
                          setProgress(0);
                        }}
                        aria-label={`عرض الصورة ${idx + 1}`}
                        className={`h-1 rounded-full transition-all cursor-pointer ${
                          idx === imgIdx
                            ? 'w-3 bg-emerald-300'
                            : 'w-1.5 bg-white/20 hover:bg-white/40'
                        }`}
                      />
                    ))}
                  </div>
                ) : null}

                <div className='h-1 w-full rounded-full bg-slate-800/90 overflow-hidden'>
                  <div
                    className='h-full bg-gradient-to-l from-emerald-400 via-sky-400 to-amber-300 transition-[width] duration-75 ease-linear motion-reduce:transition-none'
                    style={{
                      width: `${Math.min(100, Math.max(0, progress))}%`,
                    }}
                  />
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* عمود النصوص والتفاعل (45% أو كامل العرض لو لا توجد صورة) */}
        <div
          className={`${
            activeImage ? 'w-[45%]' : 'w-full'
          } min-w-0 p-1.5 sm:p-2 md:p-2.5 flex flex-col justify-between gap-1.5 overflow-hidden bg-gradient-to-br from-slate-900/90 via-slate-950/95 to-teal-950/35`}
        >
          <div className='space-y-1 min-w-0'>
            {/* 0. شارة العرض: صغيرة ومرتبة مع تصغير/طي عند الطول */}
            {campaign.promo_badge
              ? (() => {
                  const badgeText = campaign.promo_badge.trim();
                  const isLongBadge = badgeText.length > 22;
                  const isVeryLongBadge = badgeText.length > 36;

                  if (isVeryLongBadge && !expandedBody) {
                    return (
                      <div className='flex items-center justify-between gap-1 min-w-0'>
                        <span className='inline-block px-1.5 py-0.5 rounded bg-amber-400/12 border border-amber-300/25 text-amber-200 text-[6.5px] sm:text-[7px] font-bold leading-none truncate min-w-0'>
                          {badgeText}
                        </span>
                        <button
                          type='button'
                          onClick={() => setExpandedBody(true)}
                          aria-label='إظهار شارة العرض كاملة'
                          title='إظهار شارة العرض كاملة'
                          className='px-1 py-0.5 rounded bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/25 text-amber-200 text-[6.5px] font-bold inline-flex items-center gap-0.5 leading-none shrink-0 cursor-pointer transition'
                        >
                          <Eye className='w-2 h-2 shrink-0' />
                          <span>+</span>
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className='flex items-start justify-between gap-1 min-w-0'>
                      <span
                        className={`inline-block max-w-full px-1.5 py-0.5 rounded bg-amber-400/12 border border-amber-300/25 text-amber-200 font-bold leading-tight break-words min-w-0 ${
                          isLongBadge
                            ? 'text-[6.5px] sm:text-[7px]'
                            : 'text-[7px] sm:text-[7.5px]'
                        }`}
                      >
                        {badgeText}
                      </span>
                      {isVeryLongBadge ? (
                        <button
                          type='button'
                          onClick={() => setExpandedBody(false)}
                          aria-label='طي شارة العرض'
                          title='طي شارة العرض'
                          className='p-0.5 rounded bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/25 text-amber-200 text-[6.5px] font-bold leading-none shrink-0 cursor-pointer transition'
                        >
                          <EyeOff className='w-2 h-2 shrink-0' />
                        </button>
                      ) : null}
                    </div>
                  );
                })()
              : null}

            {/* 1. العنوان: أوضح عنصر نصي بتوازن، يصغّر تلقائياً عند الطول + فتح وغلق */}
            {/* 1. العنوان: الأوضح والأقوى، ويصغّر تلقائياً إذا زاد عن 55 حرف مع زر فتح/غلق */}
            {campaign.title
              ? (() => {
                  const titleText = campaign.title.trim();
                  const isOver55 = titleText.length > 55;
                  const shouldCollapseTitle = Boolean(isLongTitle) || isOver55;
                  const titleSizeClass = isOver55
                    ? 'text-[7px] sm:text-[7.5px] md:text-[8px] leading-snug'
                    : 'text-[7.5px] sm:text-[8px] md:text-[8.5px] leading-snug';

                  if (shouldCollapseTitle && !expandedTitle) {
                    return (
                      <div className='flex items-center justify-between gap-1 min-w-0'>
                        <span
                          className={`font-bold text-sky-200 truncate min-w-0 ${titleSizeClass}`}
                        >
                          {titleText}
                        </span>
                        <button
                          type='button'
                          onClick={() => setExpandedTitle(true)}
                          aria-label='إظهار العنوان كاملاً'
                          title='إظهار العنوان كاملاً'
                          className='px-1 py-0.5 rounded bg-sky-400/15 hover:bg-sky-400/25 border border-sky-300/25 text-sky-200 text-[6.5px] font-bold inline-flex items-center gap-0.5 leading-none shrink-0 cursor-pointer transition'
                        >
                          <Eye className='w-2 h-2 shrink-0' />
                          <span>+</span>
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className='flex items-start justify-between gap-1 min-w-0'>
                      <h3
                        className={`font-bold text-sky-200 break-words min-w-0 flex-1 ${titleSizeClass}`}
                      >
                        {titleText}
                      </h3>
                      {shouldCollapseTitle ? (
                        <button
                          type='button'
                          onClick={() => setExpandedTitle(false)}
                          aria-label='إخفاء العنوان الطويل'
                          title='إخفاء العنوان الطويل'
                          className='p-0.5 rounded bg-sky-400/15 hover:bg-sky-400/25 border border-sky-300/25 text-sky-200 text-[6.5px] font-bold leading-none shrink-0 cursor-pointer transition'
                        >
                          <EyeOff className='w-2 h-2 shrink-0' />
                        </button>
                      ) : null}
                    </div>
                  );
                })()
              : null}

            {/* 2. اسم المتجر: هوية المكان بوزن واضح + يصغّر ويدعم فتح/غلق لو طويل */}
            {!activeImage && sub.store_name
              ? (() => {
                  const storeText = sub.store_name.trim();
                  const isLongStore = storeText.length > 34;
                  const isVeryLongStore = storeText.length > 52;
                  const storeSizeClass = isLongStore
                    ? 'text-[7px] sm:text-[7.5px] md:text-[8px] leading-snug'
                    : 'text-[7.5px] sm:text-[8px] md:text-[8.5px] leading-snug';

                  if (isVeryLongStore && !expandedTitle) {
                    return (
                      <div className='flex items-center justify-between gap-1 min-w-0'>
                        <span
                          className={`font-bold text-teal-300/95 truncate min-w-0 ${storeSizeClass}`}
                        >
                          {storeText}
                        </span>
                        <button
                          type='button'
                          onClick={() => setExpandedTitle(true)}
                          aria-label='إظهار اسم المتجر كاملاً'
                          title='إظهار اسم المتجر كاملاً'
                          className='px-1 py-0.5 rounded bg-teal-400/15 hover:bg-teal-400/25 border border-teal-300/25 text-teal-200 text-[6.5px] font-bold inline-flex items-center gap-0.5 leading-none shrink-0 cursor-pointer transition'
                        >
                          <Eye className='w-2 h-2 shrink-0' />
                          <span>+</span>
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className='flex items-start justify-between gap-1 min-w-0'>
                      <p
                        className={`font-bold text-teal-300/95 break-words min-w-0 flex-1 ${storeSizeClass}`}
                      >
                        {storeText}
                      </p>
                      {isVeryLongStore ? (
                        <button
                          type='button'
                          onClick={() => setExpandedTitle(false)}
                          aria-label='طي اسم المتجر'
                          title='طي اسم المتجر'
                          className='p-0.5 rounded bg-teal-400/15 hover:bg-teal-400/25 border border-teal-300/25 text-teal-200 text-[6.5px] font-bold leading-none shrink-0 cursor-pointer transition'
                        >
                          <EyeOff className='w-2 h-2 shrink-0' />
                        </button>
                      ) : null}
                    </div>
                  );
                })()
              : null}

            {/* 3. الوصف: حجم متوازن + يصغّر لو طويل + يتحول لأيقونة فتح وغلق عند الطول */}
            {campaign.hook_body
              ? (() => {
                  const trimmedBody = campaign.hook_body.trim();
                  const shouldCollapseBody =
                    Boolean(isLongBody) || trimmedBody.length > 90;
                  const isDenseBody = trimmedBody.length > 85;
                  const bodySizeClass = isDenseBody
                    ? 'text-[7px] sm:text-[7.5px] md:text-[8px] leading-snug'
                    : 'text-[7.5px] sm:text-[8px] md:text-[8.5px] leading-snug';

                  if (shouldCollapseBody && !expandedBody) {
                    return (
                      <div className='flex items-center justify-between gap-1 min-w-0'>
                        <span
                          className={`text-slate-300/85 truncate min-w-0 ${bodySizeClass}`}
                        >
                          {campaign.hook_body}
                        </span>
                        <button
                          type='button'
                          onClick={() => setExpandedBody(true)}
                          aria-label='إظهار الوصف'
                          title='إظهار الوصف'
                          className='px-1.5 py-0.5 rounded bg-teal-400/15 hover:bg-teal-400/25 border border-teal-300/25 text-teal-200 text-[6.5px] sm:text-[7px] font-bold inline-flex items-center gap-0.5 leading-none shrink-0 cursor-pointer transition'
                        >
                          <Eye className='w-2.5 h-2.5 shrink-0' />
                          <span>+</span>
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className='flex items-start justify-between gap-1 min-w-0'>
                      <p
                        className={`text-slate-300/90 break-words whitespace-pre-line min-w-0 flex-1 ${bodySizeClass}`}
                      >
                        {campaign.hook_body}
                      </p>
                      {shouldCollapseBody ? (
                        <button
                          type='button'
                          onClick={() => setExpandedBody(false)}
                          aria-label='إخفاء الوصف'
                          title='إخفاء الوصف'
                          className='px-1.5 py-0.5 rounded bg-teal-400/15 hover:bg-teal-400/25 border border-teal-300/25 text-teal-200 text-[6.5px] sm:text-[7px] font-bold inline-flex items-center gap-0.5 leading-none shrink-0 cursor-pointer transition'
                        >
                          <EyeOff className='w-2.5 h-2.5 shrink-0' />
                          <span>−</span>
                        </button>
                      ) : null}
                    </div>
                  );
                })()
              : null}

            {/* 4. الموقع: معلومة ثانوية هادئة وأصغر درجة + تصغير وفتح/غلق لو طويل جداً */}
            {(() => {
              const locLabel =
                sub.location_type === 'online'
                  ? `أونلاين • ${sub.address_details || 'توصيل محلي'}`
                  : sub.address_details || 'داخل القرية';
              const trimmedLoc = locLabel.trim();
              const isLongLoc = trimmedLoc.length > 32;
              const isVeryLongLoc = trimmedLoc.length > 48;
              const locSizeClass = isLongLoc
                ? 'text-[6.5px] sm:text-[7px] leading-tight'
                : 'text-[7px] sm:text-[7.5px] leading-tight';

              if (isVeryLongLoc && !expandedBody) {
                return (
                  <div
                    className={`text-teal-200/80 flex items-center justify-between gap-1 pt-0.5 min-w-0 ${locSizeClass}`}
                  >
                    <div className='flex items-center gap-1 min-w-0'>
                      {sub.location_type === 'online' ? (
                        <Globe className='w-2.5 h-2.5 text-sky-300/85 shrink-0' />
                      ) : (
                        <MapPin className='w-2.5 h-2.5 text-emerald-300/85 shrink-0' />
                      )}
                      <span className='truncate min-w-0'>{trimmedLoc}</span>
                    </div>
                    <button
                      type='button'
                      onClick={() => setExpandedBody(true)}
                      aria-label='إظهار العنوان كاملاً'
                      title='إظهار العنوان كاملاً'
                      className='px-1 py-0.5 rounded bg-teal-400/15 hover:bg-teal-400/25 border border-teal-300/25 text-teal-200 text-[6.5px] font-bold inline-flex items-center gap-0.5 leading-none shrink-0 cursor-pointer transition'
                    >
                      <Eye className='w-2 h-2 shrink-0' />
                      <span>+</span>
                    </button>
                  </div>
                );
              }

              return (
                <div
                  className={`text-teal-200/80 flex items-start justify-between gap-1 pt-0.5 min-w-0 ${locSizeClass}`}
                >
                  <div className='flex items-start gap-1 min-w-0 flex-1'>
                    {sub.location_type === 'online' ? (
                      <Globe className='w-2.5 h-2.5 text-sky-300/85 shrink-0 mt-0.5' />
                    ) : (
                      <MapPin className='w-2.5 h-2.5 text-emerald-300/85 shrink-0 mt-0.5' />
                    )}
                    <span
                      className={`min-w-0 ${
                        isVeryLongLoc ? 'break-words' : 'truncate'
                      }`}
                    >
                      {trimmedLoc}
                    </span>
                  </div>
                  {isVeryLongLoc ? (
                    <button
                      type='button'
                      onClick={() => setExpandedBody(false)}
                      aria-label='طي العنوان'
                      title='طي العنوان'
                      className='p-0.5 rounded bg-teal-400/15 hover:bg-teal-400/25 border border-teal-300/25 text-teal-200 text-[6.5px] font-bold leading-none shrink-0 cursor-pointer transition'
                    >
                      <EyeOff className='w-2 h-2 shrink-0' />
                    </button>
                  ) : null}
                </div>
              );
            })()}
          </div>

          {/* التفاعل والتواصل: صف أول للتفاعل والمعاينة، وصف ثانٍ للواتساب والاتصال بمسافات مريحة */}
          <div className='pt-1 border-t border-cyan-400/10 flex flex-col gap-1 min-w-0'>
            <div className='flex items-center justify-between gap-1 min-w-0'>
              <div className='flex items-center gap-1 min-w-0'>
                {campaign.allow_reactions ? (
                  <button
                    type='button'
                    onClick={() => void handleToggleLike()}
                    className={`px-1.5 py-0.5 rounded text-[6.5px] sm:text-[7px] font-bold inline-flex items-center gap-0.5 border cursor-pointer active:scale-95 transition whitespace-nowrap leading-none shrink-0 ${
                      isLiked
                        ? 'bg-rose-500/15 border-rose-400/30 text-rose-200'
                        : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.08] text-slate-300'
                    }`}
                  >
                    <Heart
                      className={`w-2 h-2 shrink-0 ${
                        isLiked
                          ? 'fill-rose-400 text-rose-400'
                          : 'text-rose-300/80'
                      }`}
                    />
                    <span className='tabular-nums'>
                      {campaign.likes_count || 0}
                    </span>
                  </button>
                ) : null}

                {campaign.allow_comments ? (
                  <button
                    type='button'
                    onClick={() => void handleToggleCommentsDrawer()}
                    className='px-1.5 py-0.5 rounded bg-sky-500/10 hover:bg-sky-500/18 border border-sky-400/20 text-sky-200 text-[6.5px] sm:text-[7px] font-bold inline-flex items-center gap-0.5 cursor-pointer active:scale-95 transition whitespace-nowrap leading-none shrink-0'
                  >
                    <MessageSquare className='w-2 h-2 text-sky-300/85 shrink-0' />
                    <span className='tabular-nums'>
                      {campaign.comments_count || 0}
                    </span>
                  </button>
                ) : null}
              </div>

              {imagesCount > 0 ? (
                <button
                  type='button'
                  onClick={() => {
                    setPreviewIdx(imgIdx);
                    setPreviewOpen(true);
                  }}
                  title='معاينة صور العرض'
                  aria-label='معاينة صور العرض'
                  className='px-3 py-1 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-300/25 text-sky-200 text-[8.5px] sm:text-[9px] font-bold inline-flex items-center gap-1 active:scale-95 transition whitespace-nowrap leading-none shrink-0 cursor-pointer'
                >
                  <Eye className='w-3 h-3 shrink-0' />
                  <span>معاينة</span>
                </button>
              ) : null}
            </div>

            <div className='grid grid-cols-2 gap-1 min-w-0'>
              {waUrl ? (
                <a
                  href={waUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                  onClick={() => void handleTrackContactClick()}
                  className={`${
                    campaign.contact_phone || sub.phone ? '' : 'col-span-2'
                  } px-1.5 py-1 rounded bg-emerald-600/85 hover:bg-emerald-500 text-slate-50 text-[7px] sm:text-[7.5px] font-bold inline-flex items-center justify-center gap-0.5 active:scale-95 transition whitespace-nowrap leading-none min-w-0`}
                >
                  <MessageCircle className='w-2.5 h-2.5 shrink-0' />
                  <span className='truncate'>واتساب</span>
                </a>
              ) : null}

              <a
                href={`tel:${campaign.contact_phone || sub.phone}`}
                onClick={() => void handleTrackContactClick()}
                className={`${
                  waUrl ? '' : 'col-span-2'
                } px-1.5 py-1 rounded bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-300/20 text-cyan-100 text-[7px] sm:text-[7.5px] font-bold inline-flex items-center justify-center gap-0.5 active:scale-95 transition whitespace-nowrap leading-none min-w-0`}
              >
                <Phone className='w-2.5 h-2.5 text-teal-300 shrink-0' />
                <span className='truncate'>اتصال</span>
              </a>
            </div>
          </div>
        </div>

        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
        {/* ============= */}
      </div>
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* موديل معاينة الصور: يظهر عبر Portal في منتصف الشاشة الحقيقية بدون قص */}
      {previewOpen && imagesCount > 0 && typeof document !== 'undefined'
        ? createPortal(
            <div
              dir='rtl'
              onClick={() => setPreviewOpen(false)}
              className='fixed inset-0 z-[9999] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 pt-16'
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className='w-full max-w-[340px] sm:max-w-[400px] rounded-2xl bg-slate-900 border border-cyan-400/30 shadow-2xl p-3 flex flex-col gap-2.5'
              >
                {/* هيدر واضح فيه زر إغلاق أحمر كبير */}
                <div className='flex items-center justify-between gap-2 pb-1.5 border-b border-white/10'>
                  <span className='text-xs font-bold text-cyan-200 tabular-nums'>
                    صورة {previewIdx + 1} من {imagesCount}
                  </span>

                  <button
                    type='button'
                    onClick={() => setPreviewOpen(false)}
                    className='px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shadow-md transition'
                  >
                    <X className='w-4 h-4 stroke-[2.5]' />
                    <span>إغلاق</span>
                  </button>
                </div>

                {/* مساحة الصورة بحجم ثابت مريح بدون قص */}
                <div
                  onTouchStart={handleTouchStart}
                  onTouchEnd={(e) =>
                    handleTouchEnd(e, imagesCount, setPreviewIdx)
                  }
                  className='relative w-full h-[260px] sm:h-[300px] rounded-xl bg-slate-950 border border-white/10 overflow-hidden flex items-center justify-center touch-pan-y select-none'
                >
                  {previewSrc ? (
                    <Image
                      key={`${previewIdx}-${previewSrc}`}
                      src={previewSrc}
                      alt={campaign.title || 'معاينة الصورة'}
                      fill
                      sizes='(max-width: 640px) 340px, 400px'
                      draggable={false}
                      className='object-contain p-1.5 select-none pointer-events-none'
                    />
                  ) : null}

                  {imagesCount > 1 ? (
                    <>
                      <button
                        type='button'
                        onClick={() =>
                          setPreviewIdx(
                            (prev) => (prev - 1 + imagesCount) % imagesCount,
                          )
                        }
                        aria-label='الصورة السابقة'
                        className='absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-cyan-300/30 text-cyan-200 cursor-pointer shadow-md'
                      >
                        <ChevronRight className='w-4 h-4' />
                      </button>
                      <button
                        type='button'
                        onClick={() =>
                          setPreviewIdx((prev) => (prev + 1) % imagesCount)
                        }
                        aria-label='الصورة التالية'
                        className='absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-cyan-300/30 text-cyan-200 cursor-pointer shadow-md'
                      >
                        <ChevronLeft className='w-4 h-4' />
                      </button>
                    </>
                  ) : null}
                </div>

                {/* صور مصغرة سريعة تحت الصورة لو في أكتر من صورة */}
                {imagesCount > 1 ? (
                  <div className='flex items-center justify-center gap-1.5 overflow-x-auto pt-0.5'>
                    {images.map((img, idx) => (
                      <button
                        key={img.url || idx}
                        type='button'
                        onClick={() => setPreviewIdx(idx)}
                        className={`relative w-9 h-9 rounded-lg overflow-hidden border shrink-0 cursor-pointer transition ${
                          idx === previewIdx
                            ? 'border-emerald-400 ring-1 ring-emerald-400'
                            : 'border-white/15 opacity-60 hover:opacity-100'
                        }`}
                      >
                        <Image
                          src={img.url}
                          alt={`صورة ${idx + 1}`}
                          fill
                          sizes='36px'
                          className='object-cover'
                        />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}

      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* ============= */}
      {/* موديل تعليقات واستفسارات العملاء عبر Portal في منتصف الشاشة */}
      {commentsOpen &&
      campaign.allow_comments &&
      typeof document !== 'undefined'
        ? createPortal(
            <div
              dir='rtl'
              onClick={() => setCommentsOpen(false)}
              className='fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 pt-16'
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className='w-full max-w-[360px] sm:max-w-[440px] max-h-[calc(100dvh-6.5rem)] rounded-2xl bg-slate-900 border border-sky-400/25 shadow-2xl p-3.5 flex flex-col gap-3 overflow-hidden'
              >
                {/* هيدر الموديل */}
                <div className='flex items-center justify-between gap-2 pb-2 border-b border-white/10 shrink-0'>
                  <div className='min-w-0'>
                    <h4 className='text-xs sm:text-sm font-extrabold text-sky-200 truncate'>
                      تعليقات واستفسارات العملاء
                    </h4>
                    <p className='text-[10px] text-slate-400 truncate'>
                      {campaign.title}
                    </p>
                  </div>

                  <button
                    type='button'
                    onClick={() => setCommentsOpen(false)}
                    aria-label='إغلاق التعليقات'
                    className='px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shadow-md transition shrink-0'
                  >
                    <X className='w-3.5 h-3.5 stroke-[2.5]' />
                    <span>إغلاق</span>
                  </button>
                </div>

                {/* نموذج إضافة تعليق جديد */}
                <form
                  onSubmit={(e) => void handleSubmitComment(e)}
                  className='space-y-2 shrink-0'
                >
                  <input
                    type='text'
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder='اسمك (اختياري)'
                    maxLength={40}
                    className='w-full min-w-0 px-2.5 py-1.5 rounded-xl bg-slate-950/90 border border-white/10 text-xs text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-sky-400/50'
                  />

                  <div className='flex items-center gap-1.5 min-w-0'>
                    <input
                      type='text'
                      value={commentInput}
                      onChange={(e) => setCommentInput(e.target.value)}
                      placeholder='اكتب تعليقك أو سؤالك...'
                      maxLength={450}
                      className='flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-slate-950/90 border border-white/10 text-xs text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-sky-400/50'
                    />
                    <button
                      type='submit'
                      disabled={sendingComment || !commentInput.trim()}
                      className='px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45 shrink-0 whitespace-nowrap transition'
                    >
                      <Send className='w-3.5 h-3.5' />
                      <span>{sendingComment ? 'إرسال...' : 'إرسال'}</span>
                    </button>
                  </div>
                </form>

                {/* قائمة التعليقات القابلة للتمرير */}
                <div className='flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5'>
                  {loadingComments ? (
                    <p className='text-xs text-slate-400 text-center py-4'>
                      جاري التحميل...
                    </p>
                  ) : commentsList.length === 0 ? (
                    <div className='rounded-xl bg-slate-950/60 border border-white/[0.06] p-4 text-center'>
                      <p className='text-xs text-slate-400'>
                        لا توجد تعليقات بعد. كن أول من يشارك سؤاله أو رأيه!
                      </p>
                    </div>
                  ) : (
                    commentsList.map((c) => (
                      <div
                        key={c.id}
                        className='rounded-xl bg-slate-950/80 border border-white/[0.07] p-2.5 space-y-1 text-xs min-w-0'
                      >
                        <div className='flex items-center justify-between gap-2 min-w-0'>
                          <span className='font-extrabold text-sky-100 break-words min-w-0'>
                            {c.author_name}
                          </span>
                          <span className='text-[10px] text-slate-500 shrink-0 whitespace-nowrap tabular-nums'>
                            {new Date(c.created_at).toLocaleDateString('ar-EG')}
                          </span>
                        </div>

                        <p className='text-slate-200/90 break-words leading-relaxed'>
                          {c.comment_text}
                        </p>

                        {c.admin_reply ? (
                          <div className='rounded-lg bg-emerald-500/10 border border-emerald-400/20 px-2.5 py-1.5 text-[11px] text-emerald-200/95 break-words'>
                            <strong>رد وصلني ناو:</strong> {c.admin_reply}
                          </div>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}

      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* موديل تنبيه صغير ومريح عند طلب إخفاء جميع الإعلانات */}
      {showHideAllModal ? (
        <div className='fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4'>
          <div
            dir='rtl'
            className='w-full max-w-sm rounded-2xl bg-slate-900 border border-white/10 p-4 space-y-3 shadow-2xl'
          >
            <div className='flex items-center justify-between gap-2'>
              <span className='text-sm font-black text-slate-100 inline-flex items-center gap-1.5'>
                <Zap className='w-4 h-4 text-emerald-400/90 shrink-0' />
                <span>إخفاء جميع الإعلانات؟</span>
              </span>
              <button
                type='button'
                onClick={() => setShowHideAllModal(false)}
                className='p-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-slate-400 cursor-pointer shrink-0'
              >
                <X className='w-3.5 h-3.5' />
              </button>
            </div>

            <p className='text-xs text-slate-300/90 leading-relaxed break-words'>
              بكده هتخفي كل الإعلانات والرعاة في الصفحة دي. بننصحك تسيبها ظاهرة
              عشان تلحق{' '}
              <span className='text-emerald-300/95 font-bold'>
                العروض والخصومات
              </span>{' '}
              المتاحة في قريتك — هتفيدك جداً!
            </p>

            <div className='flex items-center justify-end gap-2 pt-1'>
              <button
                type='button'
                onClick={() => setShowHideAllModal(false)}
                className='px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-slate-50 cursor-pointer whitespace-nowrap'
              >
                خليها ظاهرة (أفضل)
              </button>
              <button
                type='button'
                onClick={() => {
                  setHideAllAds(true);
                  setShowHideAllModal(false);
                }}
                className='px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-bold text-rose-200 cursor-pointer whitespace-nowrap'
              >
                تأكيد الإخفاء
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
