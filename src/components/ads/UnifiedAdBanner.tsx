'use client';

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

const AUTO_IMG_INTERVAL_MS = 3800; // حركة هادئة ومريحة بين صور الإعلان الواحد
const AUTO_AD_INTERVAL_MS = 9000; // وقت كافٍ ومريح لقراءة الإعلان قبل الانتقال للتالي

export default function UnifiedAdBanner({
  placement,
  maxItems = 12,
  className = '',
}: UnifiedAdBannerProps) {
  const [items, setItems] = useState<FeedAdItem[]>([]);
  const [hiddenCampaignIds, setHiddenCampaignIds] = useState<string[]>([]);
  const [hideAllAds, setHideAllAds] = useState<boolean>(false);
  const [showHideAllModal, setShowHideAllModal] = useState<boolean>(false);

  const [activeAdIdx, setActiveAdIdx] = useState<number>(0);
  const [imgIdx, setImgIdx] = useState<number>(0);
  const [pausedImages, setPausedImages] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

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
          .order('priority_weight', { ascending: false })
          .order('created_at', { ascending: false })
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
      setCommentsOpen(false);
      return;
    }
    if (activeAdIdx >= itemsCount) {
      setActiveAdIdx(0);
      setImgIdx(0);
      setCommentsOpen(false);
    }
  }, [itemsCount, activeAdIdx]);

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
    }
  }, [imagesCount, imgIdx]);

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
    if (itemsCount <= 1) return;
    setActiveAdIdx((prev) => (prev + 1) % itemsCount);
    setImgIdx(0);
    setCommentsOpen(false);
  }, [itemsCount]);

  const goPrevAd = useCallback(() => {
    if (itemsCount <= 1) return;
    setActiveAdIdx((prev) => (prev - 1 + itemsCount) % itemsCount);
    setImgIdx(0);
    setCommentsOpen(false);
  }, [itemsCount]);

  const goNextImg = useCallback(() => {
    if (imagesCount <= 1) return;
    setImgIdx((prev) => (prev + 1) % imagesCount);
  }, [imagesCount]);

  const goPrevImg = useCallback(() => {
    if (imagesCount <= 1) return;
    setImgIdx((prev) => (prev - 1 + imagesCount) % imagesCount);
  }, [imagesCount]);

  // تبديل صور الإعلان الحالي تلقائياً بسرعة ثابتة ومريحة
  useEffect(() => {
    if (
      loading ||
      hideAllAds ||
      pausedImages ||
      commentsOpen ||
      showHideAllModal ||
      imagesCount <= 1
    ) {
      return;
    }

    const imgTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setImgIdx((prev) => (prev + 1) % imagesCount);
    }, AUTO_IMG_INTERVAL_MS);

    return () => window.clearInterval(imgTimer);
  }, [
    loading,
    hideAllAds,
    pausedImages,
    commentsOpen,
    showHideAllModal,
    imagesCount,
  ]);

  // تبديل الإعلانات تلقائياً بعد عدة ثواني بسرعة ثابتة ومريحة
  useEffect(() => {
    if (
      loading ||
      hideAllAds ||
      pausedImages ||
      commentsOpen ||
      showHideAllModal ||
      itemsCount <= 1
    ) {
      return;
    }

    const adTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setImgIdx(0);
      setCommentsOpen(false);
      setActiveAdIdx((prev) => (prev + 1) % itemsCount);
    }, AUTO_AD_INTERVAL_MS);

    return () => window.clearInterval(adTimer);
  }, [
    loading,
    hideAllAds,
    pausedImages,
    commentsOpen,
    showHideAllModal,
    itemsCount,
  ]);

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

  if (loading || hideAllAds || !currentItem) return null;

  const { campaign, sub } = currentItem;
  const activeImage = images[imgIdx] || images[0] || null;
  const waUrl = buildCustomerWhatsappUrl(campaign, sub);
  const isLiked = likedIds.includes(campaign.id);
  // =================================
  // =================================
  // =================================
  // =================================

  // =================================
  // =================================
  // =================================
  // =================================
  // =================================
  // =================================
  // =================================
  // =================================
  return (
    <section
      dir='rtl'
      aria-label='إعلانات ورعاة وصلني ناو'
      className={`relative rounded-2xl bg-slate-900/80 backdrop-blur-md border border-white/10 overflow-hidden shadow-lg max-w-full ${className}`}
    >
      {/* الشريط العلوي المدمج: سطر واحد متزن بدون خروج أو تكدس */}
      <div className='px-2 sm:px-3 py-1.5 bg-slate-950/75 border-b border-white/10 flex items-center justify-between gap-1.5 min-w-0'>
        <div className='flex items-center gap-1 sm:gap-1.5 min-w-0'>
          <span className='px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[8px] sm:text-[10px] font-extrabold text-emerald-300 shrink-0 whitespace-nowrap leading-none'>
            {sub.plan_tier === 'vip' ? 'راعي' : 'إعلان'}
          </span>

          <span className='font-bold text-slate-300 text-[9px] sm:text-[11px] shrink-0 whitespace-nowrap leading-none'>
            {activeAdIdx + 1}/{visibleItems.length}
          </span>

          {visibleItems.length > 1 ? (
            <div className='flex items-center gap-0.5 shrink-0'>
              <button
                type='button'
                onClick={() => {
                  setImgIdx(0);
                  goPrevAd();
                }}
                title='الإعلان السابق'
                aria-label='الإعلان السابق'
                className='p-1 rounded-md bg-white/[0.06] hover:bg-white/[0.14] text-slate-200 cursor-pointer active:scale-95 transition shrink-0'
              >
                <ChevronRight className='w-3 h-3' />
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
                className='p-1 rounded-md bg-white/[0.06] hover:bg-white/[0.14] text-emerald-300/90 cursor-pointer active:scale-95 transition shrink-0'
              >
                {pausedImages ? (
                  <Play className='w-3 h-3' />
                ) : (
                  <Pause className='w-3 h-3' />
                )}
              </button>

              <button
                type='button'
                onClick={() => {
                  setImgIdx(0);
                  goNextAd();
                }}
                title='الإعلان التالي'
                aria-label='الإعلان التالي'
                className='p-1 rounded-md bg-white/[0.06] hover:bg-white/[0.14] text-slate-200 cursor-pointer active:scale-95 transition shrink-0'
              >
                <ChevronLeft className='w-3 h-3' />
              </button>
            </div>
          ) : null}
        </div>

        <div className='flex items-center gap-1 sm:gap-1.5 shrink-0'>
          <button
            type='button'
            onClick={() => {
              setHiddenCampaignIds((prev) => [...prev, campaign.id]);
              setImgIdx(0);
              setCommentsOpen(false);
            }}
            title='إخفاء هذا الإعلان فقط'
            className='px-1.5 sm:px-2 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 inline-flex items-center gap-1 text-[8px] sm:text-[10px] font-bold cursor-pointer transition shrink-0 whitespace-nowrap leading-none'
          >
            <EyeOff className='w-2.5 h-2.5 sm:w-3 sm:h-3 text-slate-400 shrink-0' />
            <span>
              إخفاء<span className='hidden sm:inline'> الإعلان</span>
            </span>
          </button>

          <span className='h-3 w-px bg-white/15 shrink-0' />

          <button
            type='button'
            onClick={() => setShowHideAllModal(true)}
            title='إخفاء جميع الإعلانات'
            className='px-1.5 sm:px-2 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/25 text-rose-200 text-[8px] sm:text-[10px] font-extrabold cursor-pointer transition shrink-0 whitespace-nowrap leading-none'
          >
            إخفاء الكل
          </button>
        </div>
      </div>

      {/* جسم الإعلان: متجاوب بالكامل بدون تداخل أو قص */}
      <div className='flex items-stretch min-h-[144px] sm:min-h-[154px] min-w-0'>
        {/* عمود الصورة */}
        {activeImage ? (
          <div
            onTouchStart={(e) => {
              touchStartXRef.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartXRef.current === null) return;
              const endX =
                e.changedTouches[0]?.clientX ?? touchStartXRef.current;
              const diff = endX - touchStartXRef.current;
              if (Math.abs(diff) > 35) {
                if (diff > 0) goPrevImg();
                else goNextImg();
              }
              touchStartXRef.current = null;
            }}
            className='relative w-24 sm:w-40 md:w-44 shrink-0 self-stretch min-h-[144px] bg-slate-950/90 border-l border-white/10 select-none overflow-hidden flex flex-col justify-between p-1.5'
          >
            {/* صف علوي: شارة العرض + عداد الصور بدون تراكب */}
            <div className='relative z-20 flex items-start justify-between gap-1 min-w-0'>
              {campaign.promo_badge ? (
                <span className='px-1.5 py-0.5 rounded-md bg-emerald-600/95 text-white text-[8px] sm:text-[9px] font-extrabold leading-tight break-words min-w-0 shadow-xs'>
                  {campaign.promo_badge}
                </span>
              ) : (
                <span className='w-1 shrink-0' />
              )}

              {images.length > 1 ? (
                <span className='px-1.5 py-0.5 rounded-md bg-black/75 text-white text-[8px] sm:text-[9px] font-bold shrink-0 whitespace-nowrap leading-none'>
                  {imgIdx + 1}/{images.length}
                </span>
              ) : null}
            </div>
            {/* الصورة نفسها في المنتصف مع إبقاء هامش علوي وسفلي آمن */}
            <div className='relative flex-1 w-full min-h-[76px] my-1 overflow-hidden rounded-lg group/img'>
              <Image
                key={`${campaign.id}-${imgIdx}`}
                src={activeImage.url}
                alt={campaign.title}
                fill
                sizes='(max-width: 640px) 110px, 180px'
                draggable={false}
                className='object-contain p-0.5 transition-all duration-500 ease-out motion-safe:animate-[fadeIn_0.35s_ease-out] group-hover/img:scale-[1.03]'
              />

              {/* أزرار التنقل بين الصور في المنتصف فقط */}
              {images.length > 1 ? (
                <div className='pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center justify-between z-20 px-0.5'>
                  <button
                    type='button'
                    onClick={goPrevImg}
                    aria-label='الصورة السابقة'
                    className='pointer-events-auto p-1 bg-transparent hover:bg-emerald-500/10 rounded-full text-emerald-400 hover:text-emerald-300 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] active:scale-90 transition cursor-pointer'
                  >
                    <ChevronRight className='w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]' />
                  </button>

                  <button
                    type='button'
                    onClick={goNextImg}
                    aria-label='الصورة التالية'
                    className='pointer-events-auto p-1 bg-transparent hover:bg-emerald-500/10 rounded-full text-emerald-400 hover:text-emerald-300 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] active:scale-90 transition cursor-pointer'
                  >
                    <ChevronLeft className='w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]' />
                  </button>
                </div>
              ) : null}
            </div>

            {/* اسم المتجر أسفل الصورة بمساحة مستقلة */}
            <div className='relative z-20 px-1.5 py-0.5 rounded-md bg-black/75 backdrop-blur-[2px] text-[8px] sm:text-[10px] font-extrabold text-emerald-300 text-center leading-tight break-words'>
              {sub.store_name}
            </div>
          </div>
        ) : null}

        {/* عمود النصوص والتفاعل */}
        <div className='flex-1 min-w-0 p-2 sm:p-3 flex flex-col justify-between gap-2 overflow-hidden'>
          <div className='space-y-1 min-w-0'>
            <div className='flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 min-w-0'>
              <h3 className='text-[11px] sm:text-sm font-black text-white leading-snug break-words min-w-0'>
                {campaign.title}
              </h3>
              {!activeImage ? (
                <span className='text-[9px] sm:text-[10px] font-extrabold text-emerald-300 break-words'>
                  {sub.store_name}
                </span>
              ) : null}
            </div>

            <p className='text-[10px] sm:text-xs text-slate-300 leading-relaxed break-words whitespace-pre-line min-w-0'>
              {campaign.hook_body}
            </p>

            <div className='text-[9px] sm:text-[10px] text-slate-400 flex items-start gap-1 pt-0.5 leading-snug min-w-0'>
              {sub.location_type === 'online' ? (
                <>
                  <Globe className='w-3 h-3 text-blue-400 shrink-0 mt-0.5' />
                  <span className='break-words min-w-0'>
                    أونلاين • {sub.address_details || 'توصيل محلي'}
                  </span>
                </>
              ) : (
                <>
                  <MapPin className='w-3 h-3 text-emerald-400 shrink-0 mt-0.5' />
                  <span className='break-words min-w-0'>
                    {sub.address_details || 'داخل القرية'}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* شريط الأزرار: متجاوب وبسطر ثابت للأزرار القصيرة */}
          <div className='pt-1.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-1.5 min-w-0'>
            <div className='flex items-center gap-1 shrink-0'>
              {campaign.allow_reactions ? (
                <button
                  type='button'
                  onClick={() => void handleToggleLike()}
                  className={`px-1.5 sm:px-2 py-1 rounded-md text-[9px] sm:text-[10px] font-bold inline-flex items-center gap-1 border cursor-pointer active:scale-95 transition whitespace-nowrap leading-none shrink-0 ${
                    isLiked
                      ? 'bg-rose-500/20 border-rose-500/40 text-rose-200'
                      : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-slate-200'
                  }`}
                >
                  <Heart
                    className={`w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0 ${
                      isLiked ? 'fill-rose-400 text-rose-400' : 'text-rose-300'
                    }`}
                  />
                  <span>{campaign.likes_count || 0}</span>
                </button>
              ) : null}

              {campaign.allow_comments ? (
                <button
                  type='button'
                  onClick={() => void handleToggleCommentsDrawer()}
                  className='px-1.5 sm:px-2 py-1 rounded-md bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 text-blue-200 text-[9px] sm:text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition whitespace-nowrap leading-none shrink-0'
                >
                  <MessageSquare className='w-2.5 h-2.5 sm:w-3 sm:h-3 text-blue-300 shrink-0' />
                  <span>{campaign.comments_count || 0}</span>
                </button>
              ) : null}
            </div>

            <div className='flex items-center gap-1 mr-auto shrink-0'>
              {waUrl ? (
                <a
                  href={waUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                  onClick={() => void handleTrackContactClick()}
                  className='px-1.5 sm:px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[9px] sm:text-[10px] font-extrabold inline-flex items-center gap-1 active:scale-95 transition whitespace-nowrap leading-none shrink-0'
                >
                  <MessageCircle className='w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0' />
                  <span>واتساب</span>
                </a>
              ) : null}

              <a
                href={`tel:${campaign.contact_phone || sub.phone}`}
                onClick={() => void handleTrackContactClick()}
                className='px-1.5 sm:px-2 py-1 rounded-md bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-slate-100 text-[9px] sm:text-[10px] font-extrabold inline-flex items-center gap-1 active:scale-95 transition whitespace-nowrap leading-none shrink-0'
              >
                <Phone className='w-2.5 h-2.5 sm:w-3 sm:h-3 text-emerald-300 shrink-0' />
                <span>اتصال</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* قسم الكومنتات عند الفتح */}
      {commentsOpen && campaign.allow_comments ? (
        <div className='p-2.5 sm:p-3 bg-slate-950/85 border-t border-white/10 space-y-2.5 min-w-0'>
          <div className='flex items-center justify-between gap-2'>
            <span className='text-[11px] font-extrabold text-blue-200 break-words'>
              تعليقات واستفسارات العملاء
            </span>
            <button
              type='button'
              onClick={() => setCommentsOpen(false)}
              className='p-1 rounded-md bg-white/5 hover:bg-white/10 text-slate-400 cursor-pointer shrink-0'
            >
              <X className='w-3 h-3' />
            </button>
          </div>

          <form
            onSubmit={(e) => void handleSubmitComment(e)}
            className='flex flex-col sm:flex-row gap-1.5 min-w-0'
          >
            <input
              type='text'
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder='اسمك (اختياري)'
              maxLength={40}
              className='sm:w-32 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-800 border border-white/15 text-xs sm:text-[11px] text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-400/60'
            />
            <input
              type='text'
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder='اكتب تعليقك أو سؤالك...'
              maxLength={450}
              className='flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-800 border border-white/15 text-xs sm:text-[11px] text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-400/60'
            />
            <button
              type='submit'
              disabled={sendingComment || !commentInput.trim()}
              className='px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-[11px] font-extrabold text-white inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45 shrink-0 whitespace-nowrap'
            >
              <Send className='w-3 h-3' />
              <span>{sendingComment ? 'إرسال...' : 'إرسال'}</span>
            </button>
          </form>

          {loadingComments ? (
            <p className='text-[11px] text-slate-400 text-center py-1'>
              جاري التحميل...
            </p>
          ) : commentsList.length === 0 ? (
            <p className='text-[11px] text-slate-500 text-center py-1'>
              لا توجد تعليقات بعد.
            </p>
          ) : (
            <div className='space-y-1.5 max-h-40 overflow-y-auto'>
              {commentsList.map((c) => (
                <div
                  key={c.id}
                  className='rounded-lg bg-slate-900/90 border border-white/[0.07] p-2 space-y-0.5 text-[11px] min-w-0'
                >
                  <div className='flex items-center justify-between gap-2 min-w-0'>
                    <span className='font-extrabold text-white break-words min-w-0'>
                      {c.author_name}
                    </span>
                    <span className='text-[9px] text-slate-500 shrink-0 whitespace-nowrap'>
                      {new Date(c.created_at).toLocaleDateString('ar-EG')}
                    </span>
                  </div>
                  <p className='text-slate-200 break-words leading-relaxed'>
                    {c.comment_text}
                  </p>
                  {c.admin_reply ? (
                    <div className='rounded-md bg-emerald-500/10 border border-emerald-500/25 px-2 py-1 text-[10px] text-emerald-200 break-words'>
                      <strong>رد وصلني ناو:</strong> {c.admin_reply}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* موديل تنبيه صغير ومريح عند طلب إخفاء جميع الإعلانات */}
      {showHideAllModal ? (
        <div className='fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4'>
          <div
            dir='rtl'
            className='w-full max-w-sm rounded-2xl bg-slate-900 border border-white/15 p-4 space-y-3 shadow-2xl'
          >
            <div className='flex items-center justify-between gap-2'>
              <span className='text-sm font-black text-white inline-flex items-center gap-1.5'>
                <Zap className='w-4 h-4 text-emerald-400 shrink-0' />
                <span>إخفاء جميع الإعلانات؟</span>
              </span>
              <button
                type='button'
                onClick={() => setShowHideAllModal(false)}
                className='p-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 cursor-pointer shrink-0'
              >
                <X className='w-3.5 h-3.5' />
              </button>
            </div>

            <p className='text-xs text-slate-300 leading-relaxed break-words'>
              بكده هتخفي كل الإعلانات والرعاة في الصفحة دي. بننصحك تسيبها ظاهرة
              عشان تلحق{' '}
              <span className='text-emerald-300 font-bold'>
                العروض والخصومات
              </span>{' '}
              المتاحة في قريتك — هتفيدك جداً!
            </p>

            <div className='flex items-center justify-end gap-2 pt-1'>
              <button
                type='button'
                onClick={() => setShowHideAllModal(false)}
                className='px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white cursor-pointer whitespace-nowrap'
              >
                خليها ظاهرة (أفضل)
              </button>
              <button
                type='button'
                onClick={() => {
                  setHideAllAds(true);
                  setShowHideAllModal(false);
                }}
                className='px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-rose-200 cursor-pointer whitespace-nowrap'
              >
                تأكيد الإخفاء
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
  // =========
  // =========
  // =========
  // =========
  // =========
  // =========
  // =========
  // =========
  // =========
  // =========
  // =========
}
