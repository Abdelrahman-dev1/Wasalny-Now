'use client';

import { createPortal } from 'react-dom';

import Image from 'next/image';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  ArrowUp,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Eye,
  Flame,
  Heart,
  Layers,
  LayoutGrid,
  MessageCircle,
  MessageSquare,
  MicOff,
  Mic,
  Pause,
  Phone,
  Play,
  RotateCcw,
  Scale,
  Search,
  Send,
  Store,
  Trophy,
  X,
  Zap,
  Plus,
  Globe,
  MapPin,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { isCampaignDeliverableNow } from '@/lib/wasalny-ads/typesAndEngine';
import { CompareAdCard } from '../CompareAdCard';

type TimeFilterKey = 'all' | 'today' | 'week' | 'month';
type CategoryFilterKey =
  | 'all'
  | 'ad_details'
  | 'active'
  | 'sponsors'
  | 'favorites';
type MoodFilterKey = 'all' | 'deals' | 'nearby' | 'popular' | 'fresh';
type SortOrderKey = 'newest' | 'oldest' | 'popular';
type ViewModeKey = 'showcase' | 'compact' | 'grid';

interface MerchantSubRow {
  id: string;
  store_name?: string | null;
  plan_tier?: string | null;
  subscription_status?: string | null;
  location_type?: string | null;
  address_details?: string | null;
  phone?: string | null;
}

export interface AdEngagementRecord {
  id: string;
  campaign_id: string;
  engagement_type: string;
  author_name?: string | null;
  comment_text?: string | null;
  admin_reply?: string | null;
  is_hidden?: boolean | null;
  created_at: string;
}

export interface DirectoryAdItem {
  id: string;
  title: string;
  description: string;
  storeName: string;
  locationText: string;
  isOnline: boolean;
  promoBadge: string;
  images: string[];
  createdAt: string | null;
  placements: string[];
  isActive: boolean;
  isSponsor: boolean;
  phone: string;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  displayOrder?: number;
  clicksCount: number;
}

interface AdsDirectoryBoardProps {
  pageTitle?: string;
  defaultPlacementFilter?: CategoryFilterKey;
  pageSize?: number;
}

const FAVORITES_STORAGE_KEY = 'wasalny_now_ads_favorites_v1';
const HERO_INTERVAL_MS = 4500;
const AUTO_TOUR_INTERVAL_MS = 3500;

const HOOK_LINES = [
  'مين قال إن العروض الحلوة محتاجة مشوار؟ كل جديد في مكان واحد',
  'لفّ على العروض دلوقتي قبل ما تخلص ووفّر أكتر مع وصلني ناو',
  'تجار ورعاة قريتك وعروض أونلاين جاهزين لطلبك بخطوة واحدة',
  'فرص مميزة بتتجدد — شوف إيه الجديد النهاردة واختر الأنسب ليك',
];

function normalizeArabicText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[أإآا]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ـ/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getFriendlyPlacementLabel(rawPlacement: string): string {
  const key = rawPlacement.trim().toLowerCase();
  const map: Record<string, string> = {
    ad_details: 'قسم تفاصيل العروض',
    home: 'الواجهة الرئيسية',
    profile: 'الملف الشخصي',
    searching_driver: 'أثناء البحث عن كابتن',
    searching_orders: 'أثناء البحث عن طلبات',
    trip_completed: 'بعد إتمام المشوار',
    banner: 'بانر مميز',
    feed: 'خلاصة العروض',
    sponsors: 'ركن الرعاة',
  };
  if (map[key]) return map[key];
  const cleaned = rawPlacement.replace(/[_-]+/g, ' ').trim();
  if (!cleaned || /^[a-z0-9 _-]+$/i.test(cleaned)) {
    return 'قسم عروض مميز';
  }
  return cleaned;
}

function toStringArray(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => String(item).trim()).filter(Boolean);
        }
      } catch {
        // ignore JSON parse error
      }
    }
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function extractImagesList(raw: Record<string, unknown>): string[] {
  const urls: string[] = [];

  const pushCandidate = (val: unknown) => {
    if (!val) return;
    if (typeof val === 'string') {
      const s = val.trim();
      if (!s) return;
      if (s.startsWith('[') || s.startsWith('{')) {
        try {
          pushCandidate(JSON.parse(s));
          return;
        } catch {
          // treat as plain string url
        }
      }
      if (s.includes(',') && !s.startsWith('data:')) {
        s.split(',').forEach((part) => {
          const p = part.trim();
          if (p) urls.push(p);
        });
      } else {
        urls.push(s);
      }
      return;
    }

    if (Array.isArray(val)) {
      val.forEach((entry) => pushCandidate(entry));
      return;
    }

    if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      const nested =
        obj.url ??
        obj.image_url ??
        obj.src ??
        obj.publicUrl ??
        obj.public_url ??
        obj.path;
      if (nested) pushCandidate(nested);
    }
  };

  pushCandidate(raw.images);
  pushCandidate(raw.image_urls);
  pushCandidate(raw.media_urls);
  pushCandidate(raw.gallery);
  pushCandidate(raw.image_url);
  pushCandidate(raw.image);
  pushCandidate(raw.banner_url);
  pushCandidate(raw.cover_url);
  pushCandidate(raw.photo_url);
  pushCandidate(raw.thumbnail_url);

  return Array.from(new Set(urls.filter((u) => u.length > 2)));
}

function normalizeCampaignRecord(
  raw: Record<string, unknown>,
  subMap: Map<string, MerchantSubRow>,
  index: number,
): DirectoryAdItem {
  const subId = String(
    raw.subscription_id ??
      raw.merchant_sub_id ??
      raw.sub_id ??
      raw.merchant_id ??
      raw.sponsor_id ??
      '',
  );
  const sub = subId ? subMap.get(subId) : undefined;

  const id = String(raw.id ?? raw.uuid ?? `ad-${index}`);
  const title =
    String(
      raw.title ?? raw.name ?? raw.campaign_name ?? `إعلان #${index + 1}`,
    ).trim() || `إعلان #${index + 1}`;

  const description = String(
    raw.hook_body ??
      raw.description ??
      raw.subtitle ??
      raw.details ??
      raw.notes ??
      '',
  ).trim();

  const storeName = String(
    raw.store_name ??
      sub?.store_name ??
      raw.merchant_name ??
      raw.brand_name ??
      'معلن وصلني ناو',
  ).trim();

  const address = String(
    raw.address_details ?? sub?.address_details ?? '',
  ).trim();
  const locType = String(
    raw.location_type ?? sub?.location_type ?? '',
  ).toLowerCase();
  const isOnline = locType === 'online';
  const locationText = isOnline
    ? `أونلاين • ${address || 'توصيل محلي'}`
    : address || 'داخل القرية';

  const promoBadge = String(
    raw.promo_badge ?? raw.badge ?? raw.category ?? '',
  ).trim();
  const images = extractImagesList(raw);

  const createdAtRaw =
    raw.created_at ?? raw.inserted_at ?? raw.updated_at ?? null;
  const createdAt = createdAtRaw ? String(createdAtRaw) : null;

  const placements = toStringArray(
    raw.placements ?? raw.placement ?? raw.target_placements ?? [],
  );

  const isPaused = Boolean(raw.is_paused_manual);
  const isArchived = Boolean(raw.is_archived);
  const activeFlag = typeof raw.is_active === 'boolean' ? raw.is_active : true;
  const isActive = activeFlag && !isPaused && !isArchived;

  const planTier = String(sub?.plan_tier ?? raw.plan_tier ?? '').toLowerCase();
  const isSponsor =
    planTier === 'vip' ||
    Boolean(raw.is_sponsor) ||
    placements.some((p) => p.toLowerCase().includes('sponsor'));

  const phone = String(raw.contact_phone ?? sub?.phone ?? '').trim();
  const likesCount = Number(raw.likes_count ?? 0) || 0;
  const commentsCount = Number(raw.comments_count ?? 0) || 0;
  const viewsCount = Number(raw.views_count ?? raw.impressions_count ?? 0) || 0;
  const clicksCount = Number(raw.clicks_count ?? 0) || 0;

  return {
    id,
    title,
    description,
    storeName,
    locationText,
    isOnline,
    promoBadge,
    images,
    createdAt,
    placements,
    isActive,
    isSponsor,
    phone,
    likesCount,
    commentsCount,
    viewsCount,
    clicksCount,
    displayOrder: Number(raw.display_order ?? 100),
  };
}

function passesTimeFilter(
  createdAt: string | null,
  filter: TimeFilterKey,
): boolean {
  if (filter === 'all') return true;
  if (!createdAt) return false;

  const timestamp = Date.parse(createdAt);
  if (Number.isNaN(timestamp)) return false;

  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();

  if (filter === 'today') return timestamp >= startOfToday;
  if (filter === 'week')
    return timestamp >= Date.now() - 7 * 24 * 60 * 60 * 1000;
  if (filter === 'month')
    return timestamp >= Date.now() - 30 * 24 * 60 * 60 * 1000;
  return true;
}

function buildWhatsappHref(ad: DirectoryAdItem): string | null {
  const rawDigits = ad.phone.replace(/\D/g, '');
  if (!rawDigits) return null;
  let normalizedPhone = rawDigits;
  if (normalizedPhone.startsWith('01') && normalizedPhone.length === 11) {
    normalizedPhone = `2${normalizedPhone}`;
  }
  const msg = `مرحباً ${ad.storeName}، شاهدت إعلان "${ad.title}" عبر وصلني ناو وأرغب في الاستفسار عن التفاصيل.`;
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(msg)}`;
}

export default function AdsDirectoryBoard({
  pageTitle = 'صفحة الإعلانات',
  defaultPlacementFilter = 'all',
  pageSize = 6,
}: AdsDirectoryBoardProps) {
  // ================
  // ================
  // ================
  const peekTouchStartXRef = useRef<number | null>(null);
  const peekDidSwipeRef = useRef<boolean>(false);
  // ================
  // ================
  // ================
  const cardTouchRef = useRef<{
    id: string;
    startX: number | null;
    didSwipe: boolean;
  } | null>(null);
  // ================
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const didSwipeRef = useRef(false);
const [adImgIdxMap, setAdImgIdxMap] = useState<Record<string, number>>({});
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    didSwipeRef.current = false;
  };

  const handleTouchEnd = (
    e: React.TouchEvent<HTMLDivElement>,
    total: number,
    setIdx: React.Dispatch<React.SetStateAction<number>>,
  ) => {
    if (
      touchStartX.current === null ||
      touchStartY.current === null ||
      total <= 1 ||
      typeof setIdx !== 'function'
    ) {
      touchStartX.current = null;
      touchStartY.current = null;
      return;
    }

    const dx = e.changedTouches[0].clientX - touchStartX.current;
    const dy = e.changedTouches[0].clientY - touchStartY.current;

    touchStartX.current = null;
    touchStartY.current = null;

    if (Math.abs(dx) < 40 || Math.abs(dy) > Math.abs(dx)) return;

    didSwipeRef.current = true;

    if (dx < 0) {
      setIdx((prev) => (prev + 1) % total);
    } else {
      setIdx((prev) => (prev - 1 + total) % total);
    }
  };
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  // ================
  const [ads, setAds] = useState<DirectoryAdItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // الفلاتر والترتيب والعرض
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterKey>(
    defaultPlacementFilter,
  );
  const [moodFilter, setMoodFilter] = useState<MoodFilterKey>('all');
  const [timeFilter, setTimeFilter] = useState<TimeFilterKey>('all');
  const [sortOrder, setSortOrder] = useState<SortOrderKey>('newest');
  const [viewMode, setViewMode] = useState<ViewModeKey>('showcase');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  // ==========
  // ==========
  // ==========

  const [peekOffer, setPeekOffer] = useState<
    (typeof specialOffers)[number] | null
  >(null);

  // ==========
  // ==========
  const emptySubscribe = () => () => {};

  const isSpeechRecognitionSupported = useSyncExternalStore(
    emptySubscribe,
    () =>
      typeof window !== 'undefined' &&
      Boolean(
        (
          window as unknown as {
            SpeechRecognition?: unknown;
            webkitSpeechRecognition?: unknown;
          }
        ).SpeechRecognition ||
        (
          window as unknown as {
            SpeechRecognition?: unknown;
            webkitSpeechRecognition?: unknown;
          }
        ).webkitSpeechRecognition,
      ),
    () => false,
  );

  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<{
    stop: () => void;
    start: () => void;
  } | null>(null);

  const handleToggleVoiceSearch = () => {
    if (!isSpeechRecognitionSupported) return;

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult:
          | ((event: {
              results: ArrayLike<ArrayLike<{ transcript: string }>>;
            }) => void)
          | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult:
          | ((event: {
              results: ArrayLike<ArrayLike<{ transcript: string }>>;
            }) => void)
          | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRecognitionCtor =
      win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) return;

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'ar-EG';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setSearchQuery(transcript);
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);

    try {
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // ==========
  // الهيرو السلايدر التلقائي والجولات
  const [heroIndex, setHeroIndex] = useState<number>(0);
  const [heroPaused, setHeroPaused] = useState<boolean>(false);
  const [heroProgress, setHeroProgress] = useState<number>(0);
  const [autoTourActive, setAutoTourActive] = useState<boolean>(false);
  const [hookIdx, setHookIdx] = useState<number>(0);

  // =============
  // =============
  // =============

  // =============
  // =============
  // =============
  // =============

  // صور متعددة لكل إعلان + لمسة تفاعلية
  const [cardImageIndexes, setCardImageIndexes] = useState<
    Record<string, number>
  >({});
  const [cardTilts, setCardTilts] = useState<
    Record<string, { x: number; y: number; rx: number; ry: number }>
  >({});

  // المفضلة والإعجاب والمشاهدة والتعليقات
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [seenIds, setSeenIds] = useState<string[]>([]);
  const [pulseId, setPulseId] = useState<string | null>(null);

  const [openCommentsAdId, setOpenCommentsAdId] = useState<string | null>(null);
  const [commentsByAd, setCommentsByAd] = useState<
    Record<string, AdEngagementRecord[]>
  >({});
  const [loadingCommentsId, setLoadingCommentsId] = useState<string | null>(
    null,
  );
  const [commentAuthor, setCommentAuthor] = useState<string>('');
  const [commentText, setCommentText] = useState<string>('');
  const [submittingComment, setSubmittingComment] = useState<boolean>(false);

  // المعاينة السريعة + المقارنة + إشعار Toast
  const [quickPeekAdId, setQuickPeekAdId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // تتبع السكرول داخل حاوية الإعلانات
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});
  const viewedMetricSentRef = useRef<Set<string>>(new Set());
  const heroTouchStartRef = useRef<number | null>(null);
  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [showScrollTopBtn, setShowScrollTopBtn] = useState<boolean>(false);
  const [reachedScrollEnd, setReachedScrollEnd] = useState<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 2400);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    const t = window.setInterval(() => {
      setHookIdx((prev) => (prev + 1) % HOOK_LINES.length);
    }, 5200);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setFavoriteIds(parsed.map(String));
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const persistFavorites = useCallback((next: string[]) => {
    setFavoriteIds(next);
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const triggerPulse = useCallback((id: string) => {
    setPulseId(id);
    window.setTimeout(() => {
      setPulseId((curr) => (curr === id ? null : curr));
    }, 520);
  }, []);
  // =============
  // =============
  // =============
  // =============
  // =============
  const loadDirectoryAds = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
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
          .limit(200),
        supabase
          .from('ad_merchants_subs')
          .select('*')
          .in('subscription_status', ['active', 'expiring_soon']),
      ]);

      if (campRes.error) {
        throw new Error(campRes.error.message);
      }

      const subMap = new Map<string, MerchantSubRow>();
      for (const s of (subRes.data as MerchantSubRow[]) || []) {
        if (s?.id) subMap.set(String(s.id), s);
      }

      const rows = (campRes.data as Record<string, unknown>[]) || [];
      const deliverableRows = rows.filter((row) => {
        const subId = String(row.subscription_id ?? '');
        const sub = subMap.get(subId);
        if (!sub) return false;

        // لو isCampaignDeliverableNow متاحة في الملف، هتمنع أي إعلان منتهي أو خارج المواعيد
        if (typeof isCampaignDeliverableNow === 'function') {
          return isCampaignDeliverableNow(row as never, sub as never, now)
            .deliverable;
        }
        return true;
      });

      const detailRows = deliverableRows.filter((row) => {
        const placements = toStringArray(
          row.placements ?? row.placement ?? row.target_placements ?? [],
        ).map((p) => p.trim().toLowerCase());
        return placements.includes('ad_details');
      });

      const normalized = detailRows.map((row, idx) =>
        normalizeCampaignRecord(row, subMap, idx),
      );
      setAds(normalized);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'تعذر تحميل الإعلانات حالياً.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, []);
  // =============
  // =============
  // =============
  // =============
  // =============
  // =============
  // =============

  useEffect(() => {
    void loadDirectoryAds();
  }, [loadDirectoryAds]);

  const recordMetric = useCallback(
    async (campaignId: string, metric: 'view' | 'click') => {
      if (metric === 'view') {
        if (viewedMetricSentRef.current.has(campaignId)) return;
        viewedMetricSentRef.current.add(campaignId);
        setSeenIds((prev) =>
          prev.includes(campaignId) ? prev : [...prev, campaignId],
        );
        setAds((prev) =>
          prev.map((item) =>
            item.id === campaignId
              ? { ...item, viewsCount: item.viewsCount + 1 }
              : item,
          ),
        );
      } else {
        setAds((prev) =>
          prev.map((item) =>
            item.id === campaignId
              ? { ...item, clicksCount: item.clicksCount + 1 }
              : item,
          ),
        );
      }

      try {
        const supabase = createClient();
        await supabase.rpc('fn_ad_increment_metric', {
          p_campaign_id: campaignId,
          p_metric: metric,
        });
      } catch {
        // non-blocking metric tracking
      }
    },
    [],
  );
  // =========
  // =========
  // =========
  // =========
  const stats = useMemo(() => {
    const totalCount = ads.length;
    const adDetailsCount = ads.filter((item) =>
      item.placements.includes('ad_details'),
    ).length;
    const activeCount = ads.filter((item) => item.isActive).length;
    const sponsorsCount = ads.filter((item) => item.isSponsor).length;
    const favoritesCount = favoriteIds.length;
    const totalInteractions = ads.reduce(
      (sum, item) => sum + item.likesCount + item.commentsCount,
      0,
    );

    return {
      totalCount,
      adDetailsCount,
      activeCount,
      sponsorsCount,
      favoritesCount,
      totalInteractions,
    };
  }, [ads, favoriteIds.length]);

  const specialOffers = useMemo(() => {
    const offers = ads.filter(
      (item) => Boolean(item.promoBadge) || item.isSponsor || item.isActive,
    );
    return [...offers].sort((a, b) => {
      const orderDiff = (a.displayOrder ?? 100) - (b.displayOrder ?? 100);
      if (orderDiff !== 0) return orderDiff;
      const timeA = a.createdAt ? Date.parse(a.createdAt) : 0;
      const timeB = b.createdAt ? Date.parse(b.createdAt) : 0;
      return (
        (Number.isNaN(timeA) ? 0 : timeA) - (Number.isNaN(timeB) ? 0 : timeB)
      );
    });
  }, [ads]);

  const filteredAds = useMemo(() => {
    const normalizedQuery = normalizeArabicText(searchQuery);

    const list = ads.filter((item) => {
      if (
        categoryFilter === 'ad_details' &&
        !item.placements.includes('ad_details')
      ) {
        return false;
      }
      if (categoryFilter === 'active' && !item.isActive) {
        return false;
      }
      if (categoryFilter === 'sponsors' && !item.isSponsor) {
        return false;
      }
      if (categoryFilter === 'favorites' && !favoriteIds.includes(item.id)) {
        return false;
      }

      if (moodFilter === 'deals' && !item.promoBadge && !item.isSponsor) {
        return false;
      }
      if (moodFilter === 'nearby' && item.isOnline) {
        return false;
      }
      if (
        moodFilter === 'popular' &&
        item.likesCount + item.commentsCount + item.viewsCount <= 0
      ) {
        return false;
      }
      if (moodFilter === 'fresh' && !passesTimeFilter(item.createdAt, 'week')) {
        return false;
      }

      if (!passesTimeFilter(item.createdAt, timeFilter)) {
        return false;
      }

      if (normalizedQuery) {
        const hay = normalizeArabicText(
          [
            item.title,
            item.description,
            item.storeName,
            item.locationText,
            item.promoBadge,
            item.placements.map(getFriendlyPlacementLabel).join(' '),
            item.placements.join(' '),
          ].join(' '),
        );
        if (!hay.includes(normalizedQuery)) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === 'popular') {
        const scoreA = a.likesCount * 2 + a.commentsCount * 3 + a.viewsCount;
        const scoreB = b.likesCount * 2 + b.commentsCount * 3 + b.viewsCount;
        return scoreB - scoreA;
      }

      const orderA = a.displayOrder ?? 100;
      const orderB = b.displayOrder ?? 100;
      if (orderA !== orderB) {
        return sortOrder === 'oldest' ? orderB - orderA : orderA - orderB;
      }

      const timeA = a.createdAt ? Date.parse(a.createdAt) : 0;
      const timeB = b.createdAt ? Date.parse(b.createdAt) : 0;
      const safeA = Number.isNaN(timeA) ? 0 : timeA;
      const safeB = Number.isNaN(timeB) ? 0 : timeB;

      return sortOrder === 'oldest' ? safeB - safeA : safeA - safeB;
    });
  }, [
    ads,
    categoryFilter,
    moodFilter,
    timeFilter,
    searchQuery,
    sortOrder,
    favoriteIds,
  ]);

  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [
    categoryFilter,
    moodFilter,
    timeFilter,
    searchQuery,
    sortOrder,
    viewMode,
  ]);
  // ====
  // ====
  // ====
  // ====
  // ====
  // ====
  // ====
  // ====
  // ====
  const totalItems = filteredAds.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const paginatedAds = useMemo(
    () => filteredAds.slice(startIndex, endIndex),
    [filteredAds, startIndex, endIndex],
  );

  // الهيرو السلايدر التلقائي مع شريط التقدم (مرتب بـ displayOrder ثم createdAt)
  const heroSlides = useMemo(() => {
    const source = filteredAds.length > 0 ? filteredAds : ads;
    const sorted = [...source].sort((a, b) => {
      const orderDiff = (a.displayOrder ?? 100) - (b.displayOrder ?? 100);
      if (orderDiff !== 0) return orderDiff;
      const timeA = a.createdAt ? Date.parse(a.createdAt) : 0;
      const timeB = b.createdAt ? Date.parse(b.createdAt) : 0;
      return (
        (Number.isNaN(timeA) ? 0 : timeA) - (Number.isNaN(timeB) ? 0 : timeB)
      );
    });
    // return sorted.slice(0, 8);
    return sorted;
  }, [filteredAds, ads]);

  const safeHeroIndex =
    heroSlides.length > 0 ? heroIndex % heroSlides.length : 0;
  const activeHeroAd = heroSlides[safeHeroIndex] ?? null;
  // =========
  // // =========
  // useEffect(() => {
  //   if (activeHeroAd) {
  //     void recordMetric(activeHeroAd.id, 'view');
  //   }
  // }, [activeHeroAd, recordMetric]);

  // useEffect(() => {
  //   if (
  //     heroPaused ||
  //     heroTouchPause ||
  //     heroSlides.length <= 1 ||
  //     openCommentsAdId ||
  //     quickPeekAdId
  //   ) {
  //     return;
  //   }

  //   const extraImages = Math.max(0, heroImages.length - 1);
  //   const effectiveIntervalMs =
  //     extraImages > 0
  //       ? Math.min(9000, HERO_INTERVAL_MS + extraImages * 1400)
  //       : HERO_INTERVAL_MS;

  //   const startTime = Date.now();
  //   const tick = window.setInterval(() => {
  //     const elapsed = Date.now() - startTime;
  //     const pct = Math.min(100, (elapsed / effectiveIntervalMs) * 100);
  //     setHeroProgress(pct);

  //     if (elapsed >= effectiveIntervalMs) {
  //       setHeroIndex((prev) => (prev + 1) % heroSlides.length);
  //       setHeroProgress(0);
  //     }
  //   }, 60);

  //   return () => window.clearInterval(tick);
  // }, [
  //   heroPaused,
  //   heroTouchPause,
  //   heroImages.length,
  //   heroSlides.length,
  //   openCommentsAdId,
  //   quickPeekAdId,
  //   safeHeroIndex,
  // ]);
  // // =========
  // =========
  // =========
  // =========
  // =========
  // =========
  // الجولات التلقائية داخل صندوق الإعلانات (متزامنة مع نهاية السكرول والشريط)
  useEffect(() => {
    if (
      !autoTourActive ||
      paginatedAds.length <= 1 ||
      openCommentsAdId ||
      quickPeekAdId
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      const container = scrollContainerRef.current;
      if (!container) return;

      const maxScroll = Math.max(
        0,
        container.scrollHeight - container.clientHeight,
      );
      if (maxScroll <= 2) {
        setScrollProgress(100);
        setAutoTourActive(false);
        showToast('أنهيت الجولة التلقائية بنجاح!');
        return;
      }

      // لو وصلنا للنهاية الفعلية للصندوق، نكمل 100% ثم نرجع للبداية ونوقف الجولة
      if (container.scrollTop >= maxScroll - 4) {
        setScrollProgress(100);
        container.scrollTo({ top: 0, behavior: 'smooth' });
        setAutoTourActive(false);
        showToast('أنهيت الجولة التلقائية بنجاح!');
        return;
      }

      const nextTop = Math.min(maxScroll, container.scrollTop + 260);
      container.scrollTo({ top: nextTop, behavior: 'smooth' });
    }, AUTO_TOUR_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [
    autoTourActive,
    paginatedAds.length,
    openCommentsAdId,
    quickPeekAdId,
    showToast,
  ]);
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
  // =========
  // =========
  // =========
  // =========
  // =========
  // =========
  // =========

  // تسجيل مشاهدة الكروت الظاهرة داخل صندوق السكرول تلقائياً
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || paginatedAds.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const adId = entry.target.getAttribute('data-ad-id');
            if (adId) {
              void recordMetric(adId, 'view');
            }
          }
        }
      },
      {
        root: container,
        threshold: 0.35,
      },
    );

    paginatedAds.forEach((item) => {
      const el = cardRefs.current[item.id];
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [paginatedAds, recordMetric]);
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
const handleContainerScroll = useCallback(() => {
  const el = scrollContainerRef.current;
  if (!el) return;

  const maxScroll = el.scrollHeight - el.clientHeight;
  if (maxScroll <= 1) {
    setScrollProgress(100);
    setShowScrollTopBtn(false);
    setReachedScrollEnd(true);
    return;
  }

  const currentTop = el.scrollTop;
  const isAtBottom = currentTop + el.clientHeight >= el.scrollHeight - 4;
  const pct = isAtBottom
    ? 100
    : Math.min(100, Math.max(0, (currentTop / maxScroll) * 100));

  setScrollProgress(pct);
  setShowScrollTopBtn(currentTop > 120);
  setReachedScrollEnd(isAtBottom);
}, []);
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    handleContainerScroll();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      handleContainerScroll();
    });
    observer.observe(el);
    if (el.firstElementChild) {
      observer.observe(el.firstElementChild);
    }

    return () => observer.disconnect();
  }, [handleContainerScroll, paginatedAds, viewMode, loading]);
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============

  const scrollBoxToTop = () => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const jumpToUnseenAd = () => {
    const target =
      paginatedAds.find((item) => !seenIds.includes(item.id)) ||
      paginatedAds[0];
    if (!target) return;
    const el = cardRefs.current[target.id];
    const container = scrollContainerRef.current;
    if (el && container) {
      container.scrollTo({
        top: Math.max(0, el.offsetTop - 16),
        behavior: 'smooth',
      });
      triggerPulse(target.id);
      showToast(`انتقلنا إلى: ${target.title}`);
    }
  };

  const pickSurpriseAd = () => {
    const pool = filteredAds.length > 0 ? filteredAds : ads;
    if (pool.length === 0) return;
    const randomItem = pool[Math.floor(Math.random() * pool.length)];
    setQuickPeekAdId(randomItem.id);
    void recordMetric(randomItem.id, 'view');
    triggerPulse(randomItem.id);
    showToast(`مفاجأة اليوم: ${randomItem.title}`);
  };

  const focusAdById = (adId: string) => {
    const idxInFiltered = filteredAds.findIndex((i) => i.id === adId);
    if (idxInFiltered === -1) return;
    const targetPage = Math.floor(idxInFiltered / pageSize) + 1;
    setCurrentPage(targetPage);
    setQuickPeekAdId(adId);
    void recordMetric(adId, 'view');
  };

  const toggleFavorite = (ad: DirectoryAdItem) => {
    const exists = favoriteIds.includes(ad.id);
    const next = exists
      ? favoriteIds.filter((id) => id !== ad.id)
      : [...favoriteIds, ad.id];
    persistFavorites(next);
    triggerPulse(ad.id);
    showToast(
      exists
        ? `تمت إزالة "${ad.title}" من المفضلة`
        : `تم حفظ "${ad.title}" في المفضلة — اطلع لبوكسات الفلاتر للمعاينة`,
    );
  };

  const handleLikeAd = async (ad: DirectoryAdItem) => {
    if (likedIds.includes(ad.id)) {
      showToast('لقد سجلت إعجابك بهذا الإعلان بالفعل');
      return;
    }

    setLikedIds((prev) => [...prev, ad.id]);
    triggerPulse(ad.id);
    setAds((prev) =>
      prev.map((item) =>
        item.id === ad.id ? { ...item, likesCount: item.likesCount + 1 } : item,
      ),
    );
    showToast('شكراً لتفاعلك! تم تسجيل الإعجاب');

    try {
      const supabase = createClient();
      await supabase.from('ad_engagements').insert({
        campaign_id: ad.id,
        engagement_type: 'like',
        author_name: 'زائر وصلني ناو',
        is_hidden: false,
      });
    } catch {
      // ignore insert error
    }
  };

  const loadComments = useCallback(async (adId: string) => {
    setLoadingCommentsId(adId);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from('ad_engagements')
        .select('*')
        .eq('campaign_id', adId)
        .eq('engagement_type', 'comment')
        .eq('is_hidden', false)
        .order('created_at', { ascending: false })
        .limit(40);

      setCommentsByAd((prev) => ({
        ...prev,
        [adId]: (data as AdEngagementRecord[]) || [],
      }));
    } finally {
      setLoadingCommentsId(null);
    }
  }, []);

  const toggleCommentsDrawer = async (adId: string) => {
    if (openCommentsAdId === adId) {
      setOpenCommentsAdId(null);
      return;
    }
    setOpenCommentsAdId(adId);
    setAutoTourActive(false);
    await loadComments(adId);
  };

  const handleAddComment = async (
    e: React.FormEvent<HTMLFormElement>,
    adId: string,
  ) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;

    setSubmittingComment(true);
    try {
      const supabase = createClient();
      const author = commentAuthor.trim() || 'زائر وصلني ناو';
      const { error } = await supabase.from('ad_engagements').insert({
        campaign_id: adId,
        engagement_type: 'comment',
        author_name: author,
        comment_text: trimmed,
        is_hidden: false,
      });

      if (!error) {
        setCommentText('');
        setAds((prev) =>
          prev.map((item) =>
            item.id === adId
              ? { ...item, commentsCount: item.commentsCount + 1 }
              : item,
          ),
        );
        await loadComments(adId);
        showToast('تم إرسال تعليقك بنجاح');
      }
    } finally {
      setSubmittingComment(false);
    }
  };

  const toggleCompareAd = (adId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(adId)) {
        return prev.filter((id) => id !== adId);
      }
      if (prev.length >= 3) {
        showToast('يمكنك مقارنة حتى 3 إعلانات كحد أقصى');
        return prev;
      }
      showToast('تمت الإضافة؛ ستجد زر المقارنة أعلى الفلاتر للمعاينة');

      return [...prev, adId];
    });
  };

  const handleCopyText = async (value: string, label: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      showToast(`تم نسخ ${label}`);
    } catch {
      showToast(`تعذر النسخ التلقائي — ${value}`);
    }
  };

  const setAdImg = (adId: string, nextIdx: number, totalImgs: number) => {
    if (totalImgs <= 0) return;
    const wrapped = ((nextIdx % totalImgs) + totalImgs) % totalImgs;
    setCardImageIndexes((prev) => ({ ...prev, [adId]: wrapped }));
  };

  const handleCardPointerMove = (
    e: React.PointerEvent<HTMLElement>,
    adId: string,
  ) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const ry = (px - 0.5) * 6;
    const rx = (0.5 - py) * 6;
    setCardTilts((prev) => ({
      ...prev,
      [adId]: { x: px * 100, y: py * 100, rx, ry },
    }));
  };

  const resetCardPointer = (adId: string) => {
    setCardTilts((prev) => {
      if (!prev[adId]) return prev;
      const copy = { ...prev };
      delete copy[adId];
      return copy;
    });
  };

  const formattedDate = (iso: string | null) => {
    if (!iso) return 'حديث';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'حديث';
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const quickPeekAd = useMemo(
    () => ads.find((i) => i.id === quickPeekAdId) || null,
    [ads, quickPeekAdId],
  );

  const compareAds = useMemo(
    () => ads.filter((i) => compareIds.includes(i.id)),
    [ads, compareIds],
  );

  const seenInCurrentPageCount = useMemo(
    () => paginatedAds.filter((i) => seenIds.includes(i.id)).length,
    [paginatedAds, seenIds],
  );

  const goPrevPage = () => {
    setCurrentPage((p) => Math.max(1, p - 1));
    scrollBoxToTop();
  };

  const goNextPage = () => {
    setCurrentPage((p) => Math.min(totalPages, p + 1));
    scrollBoxToTop();
  };
  // =============
  // =============
  // =============
  // =============
  // =============
  const marqueePool = specialOffers.slice(0, 14);
  const marqueeRowA = marqueePool.filter((_, idx) => idx % 2 === 0);
  const marqueeRowBBase = marqueePool.filter((_, idx) => idx % 2 === 1);
  const marqueeRowB =
    marqueeRowBBase.length > 0 ? marqueeRowBBase : marqueeRowA;
  // =============
  // =============
  // =============
  // =============
  // =============
  // =============
  // =============
  // =============
  // =============
  // =============
  const [heroImgState, setHeroImgState] = useState<{
    adId: string | number | null;
    index: number;
  }>({ adId: null, index: 0 });
  const [heroTouchPause, setHeroTouchPause] = useState<boolean>(false);
  const heroImgTouchStartXRef = useRef<number | null>(null);
  const heroImgDidSwipeRef = useRef<boolean>(false);
  const heroTouchResumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const activeHeroId = activeHeroAd?.id ?? safeHeroIndex;
  const heroImgIndex =
    heroImgState.adId === activeHeroId ? heroImgState.index : 0;

  const setHeroImgIndex = (updater: number | ((prev: number) => number)) => {
    setHeroImgState((prev) => {
      const currentIdx = prev.adId === activeHeroId ? prev.index : 0;
      const nextIdx =
        typeof updater === 'function' ? updater(currentIdx) : updater;
      return { adId: activeHeroId, index: nextIdx };
    });
  };

  const heroImages = activeHeroAd?.images ?? [];
  const safeHeroImgIndex =
    heroImages.length > 0 ? heroImgIndex % heroImages.length : 0;
  const currentHeroImage = heroImages[safeHeroImgIndex] ?? null;

  // تبديل تلقائي للصور الداخلية للإعلان الحالي فقط
  const HERO_INNER_IMG_MS = 2000;

  useEffect(() => {
    if (heroImages.length <= 1 || heroPaused || heroTouchPause) return;

    const timer = setInterval(() => {
      setHeroImgIndex((prev) => (prev + 1) % heroImages.length);
    }, HERO_INNER_IMG_MS);

    return () => clearInterval(timer);
  }, [heroImages.length, heroPaused, heroTouchPause, activeHeroId]);

  // تنظيف مؤقت استئناف اللمس عند إلغاء التحميل
  useEffect(() => {
    return () => {
      if (heroTouchResumeTimerRef.current) {
        clearTimeout(heroTouchResumeTimerRef.current);
      }
    };
  }, []);

  const triggerTouchCalmPause = () => {
    setHeroTouchPause(true);
    if (heroTouchResumeTimerRef.current) {
      clearTimeout(heroTouchResumeTimerRef.current);
    }
    heroTouchResumeTimerRef.current = setTimeout(() => {
      setHeroTouchPause(false);
    }, 3500);
  };

  const goPrevHeroImg = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (heroImages.length <= 1) return;
    setHeroImgIndex(
      (prev) => (prev - 1 + heroImages.length) % heroImages.length,
    );
  };

  const goNextHeroImg = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (heroImages.length <= 1) return;
    setHeroImgIndex((prev) => (prev + 1) % heroImages.length);
  };
  // =============
  // =============
  // =============
  // =============
  // =============

  const [peekImgIdx, setPeekImgIdx] = useState<number>(0);

  useEffect(() => {
    setPeekImgIdx(0);
  }, [quickPeekAdId]);

  // =============
  // =============
  // =============
  // =============
  // =============
  // =============

  // =========
  useEffect(() => {
    if (activeHeroAd) {
      void recordMetric(activeHeroAd.id, 'view');
    }
  }, [activeHeroAd, recordMetric]);

  useEffect(() => {
    if (
      heroPaused ||
      heroTouchPause ||
      heroSlides.length <= 1 ||
      openCommentsAdId ||
      quickPeekAdId
    ) {
      return;
    }

    const extraImages = Math.max(0, heroImages.length - 1);
    const effectiveIntervalMs =
      heroImages.length > 1
        ? heroImages.length * HERO_INNER_IMG_MS
        : HERO_INTERVAL_MS;

    const startTime = Date.now();
    const tick = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, (elapsed / effectiveIntervalMs) * 100);
      setHeroProgress(pct);

      if (elapsed >= effectiveIntervalMs) {
        setHeroIndex((prev) => (prev + 1) % heroSlides.length);
        setHeroProgress(0);
      }
    }, 60);

    return () => window.clearInterval(tick);
  }, [
    heroPaused,
    heroTouchPause,
    heroImages.length,
    heroSlides.length,
    openCommentsAdId,
    quickPeekAdId,
    safeHeroIndex,
  ]);
  // =========

  // =============
  // =============
  // =============
  return (
    <section
      dir='rtl'
      className='relative max-w-6xl mx-auto px-3 sm:px-6 py-5 sm:py-7 space-y-5 text-slate-100'
    >
      <style>{`
        @keyframes adMarqueeTrack {
          0% { transform: translate3d(0%, 0, 0); }
          100% { transform: translate3d(-50%, 0, 0); }
        }
        @keyframes adCardPopIn {
          from { opacity: 0; transform: translate3d(0, 12px, 0) scale(0.99); }
          to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
        }
        @keyframes adSoftPulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.25); }
          50% { box-shadow: 0 0 0 8px rgba(16, 185, 129, 0); }
        }
        .ad-marquee-track {
          display: flex;
          width: max-content;
          will-change: transform;
          backface-visibility: hidden;
          transform: translate3d(0, 0, 0);
          animation: adMarqueeTrack 24s linear infinite;
        }
        .ad-marquee-wrap:hover .ad-marquee-track {
          animation-play-state: paused;
        }
        .ad-card-enter {
          animation: adCardPopIn 0.36s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .ad-pulse-glow {
          animation: adSoftPulse 2.4s infinite;
        }
        .ads-custom-scroll::-webkit-scrollbar {
          width: 8px;
          height: 8px;
        }
        .ads-custom-scroll::-webkit-scrollbar-track {
          background: rgba(15, 23, 42, 0.65);
          border-radius: 9999px;
        }
        .ads-custom-scroll::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, rgba(16, 185, 129, 0.55), rgba(56, 189, 248, 0.55));
          border-radius: 9999px;
        }
        .ads-custom-scroll::-webkit-scrollbar-thumb:hover {
          background: linear-gradient(180deg, rgba(16, 185, 129, 0.85), rgba(56, 189, 248, 0.85));
        }
      `}</style>

      {/* إشعار Toast غير مزعج */}
      {toastMsg ? (
        <div className='fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-slate-950/95 border border-emerald-400/40 text-emerald-200 text-xs sm:text-sm font-bold shadow-2xl backdrop-blur-md flex items-center gap-2 ad-card-enter'>
          <Zap className='w-4 h-4 text-emerald-400 shrink-0' />
          <span>{toastMsg}</span>
        </div>
      ) : null}

      {/* الهيدر الرئيسي + أزرار السابق والتالي للـ pagination في الأعلى */}
      <div className='rounded-3xl bg-slate-950/75 border border-white/10 p-4 sm:p-6 backdrop-blur-xl shadow-xl space-y-4'>
        <div className='flex flex-col lg:flex-row lg:items-center justify-between gap-4'>
          <div className='space-y-1.5'>
            <div className='inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-extrabold'>
              <Flame className='w-3.5 h-3.5 text-amber-400 shrink-0 animate-pulse drop-shadow-[0_0_5px_rgba(251,191,36,0.65)]' />
              <span>عروض يوميه متجددة مع وصلني ناو</span>
            </div>
            <h1 className='text-xl sm:text-3xl font-black text-white tracking-tight'>
              {pageTitle}
            </h1>
            <p className='text-xs sm:text-sm text-emerald-200/90 font-medium transition-all'>
              {HOOK_LINES[hookIdx]}
            </p>
          </div>
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}

          {/* أزرار السابق والتالي للـ Pagination في الأعلى + مفاجأة اليوم */}
          <div className='flex flex-wrap items-center justify-between lg:justify-end gap-2'>
            <button
              type='button'
              onClick={pickSurpriseAd}
              className='group relative overflow-hidden px-3.5 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-l from-amber-500/25 via-orange-500/20 to-rose-500/25 hover:from-amber-500/35 hover:to-rose-500/35 text-amber-200 border border-amber-400/40 hover:border-amber-300/70 shadow-[0_0_18px_rgba(251,191,36,0.16)] hover:shadow-[0_0_24px_rgba(251,191,36,0.3)] active:scale-95 transition-all duration-200 cursor-pointer inline-flex items-center gap-1.5'
            >
              {/* لمعة خفيفة تمر على الزرار */}
              <span
                aria-hidden='true'
                className='pointer-events-none absolute inset-y-0 -right-1/2 w-1/2 -skew-x-20 bg-gradient-to-r from-transparent via-amber-200/25 to-transparent translate-x-full group-hover:translate-x-[-280%] transition-transform duration-700 ease-out'
              />

              {/* <Zap className='w-3.5 h-3.5 text-amber-300 fill-amber-300/30 animate-pulse transition-transform duration-200 group-hover:scale-115 group-hover:-rotate-12' /> */}

              <Zap className='w-3.5 h-3.5 text-amber-300 fill-amber-300/30 animate-bounce [animation-duration:1.15s] [animation-timing-function:cubic-bezier(0.4,0,0.2,1)] motion-reduce:animate-none transition-transform duration-200 group-hover:scale-115 group-hover:-rotate-12' />
              <span className='relative z-10'>مفاجأة ليك</span>
            </button>
            {/* =========== */}
            {/* =========== */}
            {/* =========== */}
            {/* =========== */}
            {/* =========== */}
            <div className='flex items-center gap-0.5 bg-slate-900/90 border border-white/10 rounded-lg p-0.5'>
              <button
                type='button'
                disabled={safePage <= 1 || totalItems === 0}
                onClick={goPrevPage}
                className='px-1.5 py-0.5 rounded-md text-[10px] leading-tight font-bold bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-0.5'
              >
                <ChevronRight className='w-3 h-3 shrink-0' />
                <span>السابق</span>
              </button>

              <span className='px-1 text-[10px] leading-tight font-extrabold text-sky-300 whitespace-nowrap'>
                {totalItems === 0
                  ? '0 / 0'
                  : `صفحة ${safePage} من ${totalPages}`}
              </span>

              <button
                type='button'
                disabled={safePage >= totalPages || totalItems === 0}
                onClick={goNextPage}
                className='px-1.5 py-0.5 rounded-md text-[10px] leading-tight font-bold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-0.5'
              >
                <span>التالي</span>
                <ChevronLeft className='w-3 h-3 shrink-0' />
              </button>
            </div>
            {/* =========== */}

            {/* =========== */}
            {/* =========== */}
            {/* =========== */}
            {/* =========== */}
            {/* =========== */}
            {/* =========== */}
            {/* =========== */}
          </div>
          {/* =========== */}
          {/* =========== */}
          {/* =========== */}
        </div>
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* شريطا نبض العروض المتحرك (اتجاهين عكسيين + أسهم + قراءة سريعة) */}
        {specialOffers.length > 0
          ? (() => {
              const rowA = specialOffers.filter((_, i) => i % 2 === 0);
              const rowB = specialOffers.filter((_, i) => i % 2 === 1);
              const safeRowA = rowA.length > 0 ? rowA : specialOffers;
              const safeRowB = rowB.length > 0 ? rowB : safeRowA;

              const fillRow = (items: typeof specialOffers) =>
                items.length >= 4
                  ? items
                  : [...items, ...items, ...items, ...items].slice(0, 6);

              const itemsA = fillRow(safeRowA);
              const itemsB = fillRow(safeRowB);

              const splitWords = (text?: string) =>
                (text || '').trim().split(/\s+/).filter(Boolean);

              const pauseTimers = new WeakMap<HTMLElement, number>();

              const pauseEl = (el: HTMLElement | null, ms?: number) => {
                if (!el || !el.isConnected) return;
                const prevTimer = pauseTimers.get(el);
                if (prevTimer) window.clearTimeout(prevTimer);
                el.classList.add('is-paused');
                if (typeof ms === 'number') {
                  const id = window.setTimeout(() => {
                    if (el.isConnected) el.classList.remove('is-paused');
                    pauseTimers.delete(el);
                  }, ms);
                  pauseTimers.set(el, id);
                }
              };

              const resumeEl = (el: HTMLElement | null) => {
                if (!el || !el.isConnected) return;
                const prevTimer = pauseTimers.get(el);
                if (prevTimer) {
                  window.clearTimeout(prevTimer);
                  pauseTimers.delete(el);
                }
                el.classList.remove('is-paused');
              };

              const nudgeRow = (rowKey: 'a' | 'b', delta: number) => {
                const wrap = document.querySelector<HTMLDivElement>(
                  `[data-row="${rowKey}"]`,
                );
                if (!wrap || !wrap.isConnected) return;
                pauseEl(wrap, 3500);
                wrap.scrollBy({ left: delta, behavior: 'smooth' });
              };

              const handleFocusOffer = (offerId: string | number) => {
                focusAdById(offerId);
              };

              const renderChip = (
                offer: (typeof specialOffers)[number],
                prefix: string,
                accent: 'emerald' | 'cyan',
              ) => {
                const rawStore = (offer.storeName || '').trim();
                const rawTitle = (offer.title || '').trim();
                const storeWords = splitWords(rawStore);
                const titleWords = splitWords(rawTitle);
                const hasMore = storeWords.length > 2 || titleWords.length > 2;

                const shortStore = storeWords.slice(0, 2).join(' ');
                const shortTitle = titleWords.slice(0, 2).join(' ');

                const accentClasses =
                  accent === 'emerald'
                    ? 'hover:bg-emerald-500/20 hover:border-emerald-400/40 text-emerald-300'
                    : 'hover:bg-cyan-500/20 hover:border-cyan-400/40 text-cyan-300';

                return (
                  <div
                    key={prefix}
                    dir='rtl'
                    className={`shrink-0 inline-flex items-center gap-0.5 rounded-full bg-white/[0.04] border border-white/10 px-1.5 py-[1px] text-[8.5px] sm:text-[9.5px] leading-tight text-slate-200 transition-colors duration-150 whitespace-nowrap ${accentClasses}`}
                  >
                    <button
                      type='button'
                      onClick={() => handleFocusOffer(offer.id)}
                      title={`${rawStore}: ${rawTitle}`}
                      className='inline-flex items-center gap-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400 rounded-full'
                    >
                      <Zap className='w-2 h-2 text-amber-400 shrink-0' />
                      <span className='font-extrabold max-w-[54px] sm:max-w-[78px] truncate'>
                        {shortStore}
                      </span>
                      <span className='text-slate-500'>:</span>
                      <span className='font-medium text-slate-200 max-w-[62px] sm:max-w-[92px] truncate'>
                        {shortTitle}
                      </span>
                    </button>

                    {hasMore ? (
                      <button
                        type='button'
                        onClick={(e) => {
                          e.stopPropagation();
                          setPeekOffer(offer);
                        }}
                        aria-label='قراءة الاسم والوصف الكامل'
                        title='قراءة الاسم والوصف الكامل'
                        className='p-[1px] rounded-full hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer shrink-0'
                      >
                        <Eye className='w-2 h-2' />
                      </button>
                    ) : null}
                  </div>
                );
              };

              return (
                <div className='rounded-2xl bg-slate-900/90 border border-white/10 py-1 px-1 space-y-1 overflow-hidden'>
                  {/* الصف الأول: شمال */}
                  <div className='relative flex items-center gap-0.5'>
                    <button
                      type='button'
                      onClick={() => nudgeRow('a', 160)}
                      aria-label='إزاحة الشريط الأول يمين'
                      className='z-10 shrink-0 p-0.5 rounded-full bg-slate-950/85 border border-white/10 text-slate-300 hover:text-emerald-300 cursor-pointer'
                    >
                      <ChevronRight className='w-2.5 h-2.5' />
                    </button>

                    <div
                      data-row='a'
                      dir='ltr'
                      className='ad-marquee-wrap ad-mask flex-1 overflow-x-auto no-scrollbar select-none'
                      onMouseEnter={(e) => pauseEl(e.currentTarget)}
                      onMouseLeave={(e) => resumeEl(e.currentTarget)}
                      onTouchStart={(e) => pauseEl(e.currentTarget)}
                      onTouchEnd={(e) => pauseEl(e.currentTarget, 2500)}
                    >
                      <div className='ad-marquee-track ad-track-left flex w-max items-center'>
                        <div className='flex items-center gap-1 pr-1 shrink-0'>
                          {itemsA.map((offer, i) =>
                            renderChip(offer, `a1-${offer.id}-${i}`, 'emerald'),
                          )}
                        </div>
                        <div
                          className='flex items-center gap-1 pr-1 shrink-0'
                          aria-hidden='true'
                        >
                          {itemsA.map((offer, i) =>
                            renderChip(offer, `a2-${offer.id}-${i}`, 'emerald'),
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type='button'
                      onClick={() => nudgeRow('a', -160)}
                      aria-label='إزاحة الشريط الأول يسار'
                      className='z-10 shrink-0 p-0.5 rounded-full bg-slate-950/85 border border-white/10 text-slate-300 hover:text-emerald-300 cursor-pointer'
                    >
                      <ChevronLeft className='w-2.5 h-2.5' />
                    </button>
                  </div>

                  {/* الصف الثاني: عكسه (يمين) */}
                  {specialOffers.length > 1 ? (
                    <div className='relative flex items-center gap-0.5'>
                      <button
                        type='button'
                        onClick={() => nudgeRow('b', 160)}
                        aria-label='إزاحة الشريط الثاني يمين'
                        className='z-10 shrink-0 p-0.5 rounded-full bg-slate-950/85 border border-white/10 text-slate-300 hover:text-cyan-300 cursor-pointer'
                      >
                        <ChevronRight className='w-2.5 h-2.5' />
                      </button>

                      <div
                        data-row='b'
                        dir='ltr'
                        className='ad-marquee-wrap ad-mask flex-1 overflow-x-auto no-scrollbar select-none'
                        onMouseEnter={(e) => pauseEl(e.currentTarget)}
                        onMouseLeave={(e) => resumeEl(e.currentTarget)}
                        onTouchStart={(e) => pauseEl(e.currentTarget)}
                        onTouchEnd={(e) => pauseEl(e.currentTarget, 2500)}
                      >
                        <div className='ad-marquee-track ad-track-right flex w-max items-center'>
                          <div className='flex items-center gap-1 pr-1 shrink-0'>
                            {itemsB.map((offer, i) =>
                              renderChip(offer, `b1-${offer.id}-${i}`, 'cyan'),
                            )}
                          </div>
                          <div
                            className='flex items-center gap-1 pr-1 shrink-0'
                            aria-hidden='true'
                          >
                            {itemsB.map((offer, i) =>
                              renderChip(offer, `b2-${offer.id}-${i}`, 'cyan'),
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type='button'
                        onClick={() => nudgeRow('b', -160)}
                        aria-label='إزاحة الشريط الثاني يسار'
                        className='z-10 shrink-0 p-0.5 rounded-full bg-slate-950/85 border border-white/10 text-slate-300 hover:text-cyan-300 cursor-pointer'
                      >
                        <ChevronLeft className='w-2.5 h-2.5' />
                      </button>
                    </div>
                  ) : null}

                  {/* نافذة قراءة سريعة للنص الطويل */}
                  {peekOffer ? (
                    <div
                      dir='rtl'
                      onClick={() => setPeekOffer(null)}
                      className='fixed inset-0 z-[9999] bg-black/70 flex items-center justify-center p-4'
                    >
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className='w-full max-w-sm rounded-2xl bg-slate-900 border border-white/15 p-3.5 space-y-2.5 shadow-2xl'
                      >
                        <div className='flex items-center justify-between gap-2 border-b border-white/10 pb-2'>
                          <span className='text-xs font-extrabold text-emerald-300'>
                            {peekOffer.storeName}
                          </span>
                          <button
                            type='button'
                            onClick={() => setPeekOffer(null)}
                            aria-label='إغلاق'
                            className='p-1 rounded-lg bg-rose-600/90 text-white cursor-pointer'
                          >
                            <X className='w-3.5 h-3.5' />
                          </button>
                        </div>
                        <p className='text-xs text-slate-200 leading-relaxed'>
                          {peekOffer.title}
                        </p>
                        <button
                          type='button'
                          onClick={() => {
                            handleFocusOffer(peekOffer.id);
                            setPeekOffer(null);
                          }}
                          className='w-full py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold cursor-pointer'
                        >
                          الذهاب للإعلان
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })()
          : null}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
        {/* .================== */}
      </div>
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* هيرو سلايدر متحرك تلقائياً كواجهة متجر وعروض */}
      {!loading && activeHeroAd ? (
        <div
          onMouseEnter={() => setHeroPaused(true)}
          onMouseLeave={() => setHeroPaused(false)}
          onTouchStart={(e) => {
            heroTouchStartRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (heroTouchStartRef.current === null) return;
            const endX =
              e.changedTouches[0]?.clientX ?? heroTouchStartRef.current;
            const diff = endX - heroTouchStartRef.current;
            if (Math.abs(diff) > 35) {
              if (diff > 0) {
                setHeroIndex(
                  (p) => (p - 1 + heroSlides.length) % heroSlides.length,
                );
              } else {
                setHeroIndex((p) => (p + 1) % heroSlides.length);
              }
              setHeroProgress(0);
            }
            heroTouchStartRef.current = null;
          }}
          className='relative rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900/95 to-emerald-950/35 border border-emerald-400/25 overflow-hidden shadow-2xl select-none'
        >
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}
          {/* شريط تقدم الحركة التلقائية */}
          <div className='h-1 w-full bg-slate-800/90'>
            <div
              className='h-full bg-gradient-to-l from-emerald-400 via-sky-400 to-amber-300 transition-[width] duration-75'
              style={{ width: `${heroPaused ? 100 : heroProgress}%` }}
            />
          </div>
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}

          <div className='p-3.5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5 items-center'>
            {/* ===== */}
            {/* ===== */}
            {/* ===== */}
            {/* صورة الهيرو كاملة بدون قص + تبديل داخلي للصور + لمس الموبايل */}
            <div
              onTouchStart={(e) => {
                e.stopPropagation();
                triggerTouchCalmPause();
                heroImgDidSwipeRef.current = false;
                heroImgTouchStartXRef.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchMove={(e) => {
                triggerTouchCalmPause();
                if (heroImgTouchStartXRef.current === null) return;
                const currentX =
                  e.touches[0]?.clientX ?? heroImgTouchStartXRef.current;
                if (Math.abs(currentX - heroImgTouchStartXRef.current) > 12) {
                  heroImgDidSwipeRef.current = true;
                }
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                triggerTouchCalmPause();
                if (heroImgTouchStartXRef.current === null) return;
                const endX =
                  e.changedTouches[0]?.clientX ?? heroImgTouchStartXRef.current;
                const diff = endX - heroImgTouchStartXRef.current;
                if (Math.abs(diff) > 30) {
                  heroImgDidSwipeRef.current = true;
                  if (diff > 0) goPrevHeroImg();
                  else goNextHeroImg();
                }
                heroImgTouchStartXRef.current = null;
              }}
              className='lg:col-span-5 relative h-48 sm:h-60 rounded-2xl bg-slate-950/90 border border-white/10 flex items-center justify-center p-2.5 sm:p-3 overflow-hidden'
            >
              {/* =========== */}
              {/* =========== */}
              {/* =========== */}
              {/* =========== */}
              {/* =========== */}
              {/* =========== */}
              {/* =========== */}
              {/* =========== */}
              {currentHeroImage ? (
                <Image
                  src={currentHeroImage}
                  alt={activeHeroAd.title}
                  width={800}
                  height={600}
                  sizes='(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 480px'
                  priority
                  decoding='async'
                  draggable={false}
                  className='w-full h-full max-w-full max-h-full object-contain select-none will-change-transform transition-all duration-300 ease-out sm:hover:scale-[1.03]'
                />
              ) : (
                <div className='text-center space-y-1 text-slate-400'>
                  <Store className='w-8 h-8 mx-auto text-emerald-400/70' />
                  <p className='text-xs font-bold'>{activeHeroAd.storeName}</p>
                </div>
              )}

              {/* طبقة نقر شاملة لفتح موديل المعاينة */}
              <button
                type='button'
                onClick={(e) => {
                  e.stopPropagation();
                  if (heroImgDidSwipeRef.current) {
                    heroImgDidSwipeRef.current = false;
                    return;
                  }
                  setQuickPeekAdId(activeHeroAd.id);
                }}
                aria-label={`معاينة سريعة لعرض ${activeHeroAd.title}`}
                title='معاينة سريعة للعرض'
                className='group/peek absolute inset-0 z-10 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70'
              >
                <span className='sr-only'>معاينة سريعة للعرض</span>
              </button>

              {/* 1. أعلى يمين: نوع العرض */}
              <span className='absolute top-3.5 right-3.5 sm:top-4 sm:right-4 z-20 px-2 py-0.5 rounded-full bg-emerald-600/85 backdrop-blur-sm border border-emerald-200/25 text-white text-[10px] sm:text-[11px] font-extrabold shadow pointer-events-none'>
                {activeHeroAd.isSponsor ? 'راعي مميز' : 'عرض مختار'}
              </span>

              {/* 2. أعلى يسار: شارة ترويجية */}
              {activeHeroAd.promoBadge ? (
                <span
                  title={activeHeroAd.promoBadge}
                  className='absolute top-3.5 left-3.5 sm:top-4 sm:left-4 z-20 max-w-[105px] sm:max-w-[145px] truncate px-1.5 py-[1px] rounded-full bg-amber-500/85 backdrop-blur-sm border border-amber-200/40 text-slate-950 text-[8.5px] sm:text-[9.5px] leading-tight font-bold shadow pointer-events-none'
                >
                  {activeHeroAd.promoBadge}
                </span>
              ) : null}

              {/* 3. أسفل يمين: رقم الإعلان */}
              <span className='absolute bottom-3.5 right-3.5 sm:bottom-4 sm:right-4 z-20 px-2 py-0.5 rounded-lg bg-indigo-600/85 backdrop-blur-sm border border-indigo-300/30 text-white text-[10px] font-extrabold shadow pointer-events-none'>
                إعلان #{safeHeroIndex + 1}
              </span>

              {/* 4. أسفل يسار: رقم الصورة الداخلية */}
              {heroImages.length > 0 ? (
                <span className='absolute bottom-3.5 left-3.5 sm:bottom-4 sm:left-4 z-20 px-2 py-0.5 rounded-lg bg-amber-400/90 backdrop-blur-sm border border-amber-100/40 text-slate-950 text-[10px] font-black shadow pointer-events-none'>
                  صورة {safeHeroImgIndex + 1}/{heroImages.length}
                </span>
              ) : null}
              {/* =========== */}
              {/* =========== */}
              {/* =========== */}
              {/* =========== */}
              {/* =========== */}
              {/* =========== */}
              {/* =========== */}
              {/* =========== */}
              {/* =========== */}
              {/* =========== */}
              {/* =========== */}
              {/* أسهم تبديل الصور الداخلية للإعلان الحالي */}
              {heroImages.length > 1 ? (
                <>
                  <button
                    type='button'
                    onClick={(e) => {
                      e.stopPropagation();
                      goPrevHeroImg(e);
                    }}
                    aria-label='الصورة السابقة داخل الإعلان'
                    title='الصورة السابقة'
                    className='absolute right-2 top-1/2 -translate-y-1/2 z-20 p-1.5 rounded-full bg-slate-950/75 hover:bg-slate-900 border border-white/15 text-sky-200 transition cursor-pointer'
                  >
                    <ChevronRight className='w-3.5 h-3.5' />
                  </button>

                  <button
                    type='button'
                    onClick={(e) => {
                      e.stopPropagation();
                      goNextHeroImg(e);
                    }}
                    aria-label='الصورة التالية داخل الإعلان'
                    title='الصورة التالية'
                    className='absolute left-2 top-1/2 -translate-y-1/2 z-20 p-1.5 rounded-full bg-slate-950/75 hover:bg-slate-900 border border-white/15 text-sky-200 transition cursor-pointer'
                  >
                    <ChevronLeft className='w-3.5 h-3.5' />
                  </button>

                  {/* مؤشرات نقاط للصور الداخلية */}
                  <div className='absolute bottom-2 inset-x-0 z-20 flex items-center justify-center gap-1 pointer-events-none'>
                    {heroImages.map((_, i) => (
                      <button
                        key={i}
                        type='button'
                        onClick={(e) => {
                          e.stopPropagation();
                          setHeroImgIndex(i);
                        }}
                        aria-label={`صورة ${i + 1}`}
                        className={`pointer-events-auto h-1.5 rounded-full transition-all cursor-pointer ${
                          i === safeHeroImgIndex
                            ? 'w-4 bg-amber-300'
                            : 'w-1.5 bg-white/35 hover:bg-white/60'
                        }`}
                      />
                    ))}
                  </div>
                </>
              ) : null}
            </div>
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* ================ */}
            {/* تفاصيل العرض في الهيرو — مضغوطة ومتوازنة على الموبايل */}
            <div className='lg:col-span-7 space-y-2 sm:space-y-3'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs font-bold text-emerald-300'>
                  <Store className='w-3.5 h-3.5 shrink-0' />
                  <span>{activeHeroAd.storeName}</span>
                  <span className='text-slate-500'>•</span>
                  <span className='text-slate-300/90'>
                    {activeHeroAd.locationText}
                  </span>
                </div>

                <div className='flex items-center gap-1.5'>
                  <span className='px-2 py-0.5 rounded-lg bg-white/[0.06] border border-white/10 text-[10px] sm:text-[11px] font-bold text-sky-200'>
                    المعروض {safeHeroIndex + 1} من {heroSlides.length}
                  </span>

                  <button
                    type='button'
                    onClick={() => {
                      setHeroIndex(
                        (p) => (p - 1 + heroSlides.length) % heroSlides.length,
                      );
                      setHeroProgress(0);
                    }}
                    className='p-1.5 sm:p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white transition cursor-pointer'
                    title='العرض السابق'
                  >
                    <ChevronRight className='w-3.5 h-3.5 sm:w-4 sm:h-4' />
                  </button>

                  <button
                    type='button'
                    onClick={() => setHeroPaused((p) => !p)}
                    className='p-1.5 sm:p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-emerald-300 transition cursor-pointer'
                    title={
                      heroPaused ? 'تشغيل السلايدر' : 'إيقاف السلايدر مؤقتاً'
                    }
                  >
                    {heroPaused ? (
                      <Play className='w-3.5 h-3.5' />
                    ) : (
                      <Pause className='w-3.5 h-3.5' />
                    )}
                  </button>

                  <button
                    type='button'
                    onClick={() => {
                      setHeroIndex((p) => (p + 1) % heroSlides.length);
                      setHeroProgress(0);
                    }}
                    className='p-1.5 sm:p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white transition cursor-pointer'
                    title='العرض التالي'
                  >
                    <ChevronLeft className='w-3.5 h-3.5 sm:w-4 sm:h-4' />
                  </button>
                </div>
              </div>

              {/* عنوان بألوان هادئة وواضحة */}
              <h2 className='text-base sm:text-xl font-black text-sky-200 leading-snug'>
                {activeHeroAd.title}
              </h2>

              {/* وصف مضغوط بدون فراغات زائدة */}
              {activeHeroAd.description ? (
                <p className='text-xs sm:text-[13px] text-amber-100/80 leading-normal line-clamp-2'>
                  {activeHeroAd.description}
                </p>
              ) : null}

              <div className='flex flex-wrap items-center justify-between gap-2 pt-1.5 sm:pt-2'>
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
                <div className='flex items-center gap-1.5 sm:gap-2 w-full'>
                  <button
                    type='button'
                    onClick={() => setQuickPeekAdId(activeHeroAd.id)}
                    className='flex-1 sm:flex-initial px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-[10.5px] sm:text-xs font-extrabold bg-sky-600 hover:bg-sky-500 text-white transition cursor-pointer whitespace-nowrap'
                  >
                    معاينة
                  </button>

                  {buildWhatsappHref(activeHeroAd) ? (
                    <a
                      href={buildWhatsappHref(activeHeroAd) || '#'}
                      target='_blank'
                      rel='noopener noreferrer'
                      onClick={() =>
                        void recordMetric(activeHeroAd.id, 'click')
                      }
                      className='flex-1 sm:flex-initial px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-[10.5px] sm:text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white transition inline-flex items-center justify-center gap-1 whitespace-nowrap'
                    >
                      <MessageCircle className='w-3.5 h-3.5 shrink-0' />
                      <span>واتساب</span>
                    </a>
                  ) : null}

                  <button
                    type='button'
                    onClick={() => toggleFavorite(activeHeroAd)}
                    aria-label={
                      favoriteIds.includes(activeHeroAd.id)
                        ? 'إزالة من المفضلة'
                        : 'حفظ في المفضلة'
                    }
                    className={`px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[10.5px] sm:text-xs font-bold border transition cursor-pointer inline-flex items-center justify-center gap-1 shrink-0 whitespace-nowrap ${
                      favoriteIds.includes(activeHeroAd.id)
                        ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                        : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-slate-200'
                    }`}
                  >
                    <Bookmark className='w-3.5 h-3.5 shrink-0' />
                    <span>
                      {favoriteIds.includes(activeHeroAd.id) ? 'محفوظ' : 'حفظ'}
                    </span>
                  </button>
                </div>
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}

                {/* نقاط التنقل بين عروض الهيرو */}
                <div className='flex items-center gap-1.5'>
                  {heroSlides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type='button'
                      onClick={() => {
                        setHeroIndex(idx);
                        setHeroProgress(0);
                      }}
                      aria-label={`عرض ${idx + 1}`}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === safeHeroIndex
                          ? 'w-6 bg-emerald-400'
                          : 'w-2 bg-slate-600 hover:bg-slate-400'
                      }`}
                    />
                  ))}
                </div>
              </div>
              {/* ==================== */}
              {/* ==================== */}
              {/* ==================== */}
              {/* ==================== */}
            </div>
            {/* ==================== */}
            {/* ==================== */}
            {/* ==================== */}
            {/* ==================== */}
            {/* ==================== */}
            {/* ==================== */}
            {/* ==================== */}
            {/* ==================== */}
            {/* ==================== */}
            {/* ==================== */}
            {/* ==================== */}
            {/* ==================== */}
            {/* ==================== */}
          </div>
        </div>
      ) : null}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* بوكسات التحليلات الشاملة (الكل، قسم التفاصيل، النشطة، الرعاة، المفضلة، التفاعل) */}
      <div className='grid grid-cols-3 lg:grid-cols-6 gap-1.5 sm:gap-3'>
        <button
          type='button'
          onClick={() => setCategoryFilter('all')}
          className={`text-right px-2 py-1.5 sm:p-3 rounded-lg sm:rounded-2xl border transition cursor-pointer min-w-0 ${
            categoryFilter === 'all'
              ? 'bg-sky-600/25 border-sky-400 text-white shadow-md shadow-sky-950/35'
              : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[9px] sm:text-[11px] font-bold text-slate-300 leading-tight truncate'>
            كل الإعلانات
          </div>
          <div className='text-sm sm:text-2xl font-black mt-0.5 sm:mt-1 text-white leading-tight'>
            {stats.totalCount}
          </div>
        </button>

        <button
          type='button'
          onClick={() => setCategoryFilter('ad_details')}
          className={`text-right px-2 py-1.5 sm:p-3 rounded-lg sm:rounded-2xl border transition cursor-pointer min-w-0 ${
            categoryFilter === 'ad_details'
              ? 'bg-emerald-600/25 border-emerald-400 text-white shadow-md shadow-emerald-950/35'
              : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[9px] sm:text-[11px] font-bold text-emerald-200 leading-tight truncate'>
            عروض التفاصيل
          </div>
          <div className='text-sm sm:text-2xl font-black mt-0.5 sm:mt-1 text-emerald-300 leading-tight'>
            {stats.adDetailsCount}
          </div>
        </button>

        <button
          type='button'
          onClick={() => setCategoryFilter('active')}
          className={`text-right px-2 py-1.5 sm:p-3 rounded-lg sm:rounded-2xl border transition cursor-pointer min-w-0 ${
            categoryFilter === 'active'
              ? 'bg-amber-600/25 border-amber-400 text-white shadow-md shadow-amber-950/35'
              : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[9px] sm:text-[11px] font-bold text-amber-200 leading-tight truncate'>
            متاحة ونشطة
          </div>
          <div className='text-sm sm:text-2xl font-black mt-0.5 sm:mt-1 text-amber-300 leading-tight'>
            {stats.activeCount}
          </div>
        </button>

        <button
          type='button'
          onClick={() => setCategoryFilter('sponsors')}
          className={`text-right px-2 py-1.5 sm:p-3 rounded-lg sm:rounded-2xl border transition cursor-pointer min-w-0 ${
            categoryFilter === 'sponsors'
              ? 'bg-rose-600/25 border-rose-400 text-white shadow-md shadow-rose-950/35'
              : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[9px] sm:text-[11px] font-bold text-rose-200 leading-tight truncate'>
            الرعاة والشركاء
          </div>
          <div className='text-sm sm:text-2xl font-black mt-0.5 sm:mt-1 text-rose-300 leading-tight'>
            {stats.sponsorsCount}
          </div>
        </button>

        <button
          type='button'
          onClick={() => setCategoryFilter('favorites')}
          className={`text-right px-2 py-1.5 sm:p-3 rounded-lg sm:rounded-2xl border transition cursor-pointer min-w-0 ${
            categoryFilter === 'favorites'
              ? 'bg-fuchsia-600/25 border-fuchsia-400 text-white shadow-md shadow-fuchsia-950/35'
              : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
          }`}
        >
          <div className='text-[9px] sm:text-[11px] font-bold text-fuchsia-200 leading-tight truncate'>
            المفضلة المحفوظة
          </div>
          <div className='text-sm sm:text-2xl font-black mt-0.5 sm:mt-1 text-fuchsia-300 leading-tight'>
            {stats.favoritesCount}
          </div>
        </button>

        <div className='text-right px-2 py-1.5 sm:p-3 rounded-lg sm:rounded-2xl bg-slate-900/80 border border-white/10 min-w-0'>
          <div className='text-[9px] sm:text-[11px] font-bold text-cyan-200 leading-tight truncate'>
            إجمالي التفاعل
          </div>
          <div className='text-sm sm:text-2xl font-black mt-0.5 sm:mt-1 text-cyan-300 leading-tight'>
            {stats.totalInteractions}
          </div>
        </div>
      </div>
      {/* ============ */}

      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}

      {/* شريط البحث + زر الترتيب بجانبه + فلاتر الوقت والمواضيع وأنماط العرض */}
      <div className='rounded-2xl sm:rounded-3xl bg-slate-900/85 border border-white/10 p-2.5 sm:p-4 space-y-2.5 sm:space-y-3.5 backdrop-blur-md'>
        <div className='flex flex-col sm:flex-row items-stretch sm:items-center gap-2'>
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          <div className='relative flex-1 min-w-0'>
            {/* ========================= */}
            {/* ========================= */}
            <Search className='w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 right-3 pointer-events-none' />
            <input
              type='search'
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder='ابحث بالعرض، المتجر، الخصم، أو المكان...'
              className={`w-full pr-9 sm:pr-10 ${isSpeechRecognitionSupported ? 'pl-9 sm:pl-11' : 'pl-3 sm:pl-4'} py-2 sm:py-2.5 rounded-xl sm:rounded-2xl bg-slate-950/90 border border-white/10 text-xs sm:text-sm text-white placeholder:text-[10.5px] sm:placeholder:text-sm placeholder:text-slate-400 placeholder:truncate focus:outline-none focus:border-emerald-400 [&::-webkit-search-cancel-button]:appearance-none`}
            />
            {/* ======== */}
            {/* ======== */}
            {/* ======== */}
            {/* ======== */}
            {isSpeechRecognitionSupported && (
              <button
                type='button'
                onClick={handleToggleVoiceSearch}
                aria-label={isListening ? 'إيقاف البحث الصوتي' : 'البحث الصوتي'}
                title={
                  isListening ? 'جاري الاستماع... اضغط للإيقاف' : 'بحث بالصوت'
                }
                className={`absolute top-1/2 -translate-y-1/2 left-1.5 sm:left-2.5 w-6 h-6 sm:w-7 sm:h-7 rounded-lg sm:rounded-xl flex items-center justify-center transition cursor-pointer ${
                  isListening
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-400/50 animate-pulse'
                    : 'text-slate-400 hover:text-emerald-300 hover:bg-white/5'
                }`}
              >
                {isListening ? (
                  <MicOff className='w-3.5 h-3.5 sm:w-4 sm:h-4' />
                ) : (
                  <Mic className='w-3.5 h-3.5 sm:w-4 sm:h-4' />
                )}
              </button>
            )}
          </div>
          {/* ========================= */}

          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}
          {/* ========================= */}

          {/* زر الترتيب بجانب البحث مباشرة */}
          <div className='flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar'>
            <button
              type='button'
              onClick={() =>
                setSortOrder((prev) =>
                  prev === 'newest'
                    ? 'popular'
                    : prev === 'popular'
                      ? 'oldest'
                      : 'newest',
                )
              }
              className='flex-1 sm:flex-initial px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl sm:rounded-2xl text-[11px] sm:text-sm font-bold sm:font-extrabold bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-200 border border-emerald-400/35 transition cursor-pointer shrink-0 whitespace-nowrap'
            >
              الترتيب:{' '}
              {sortOrder === 'newest'
                ? 'الأحدث أولاً'
                : sortOrder === 'popular'
                  ? 'الأعلى تفاعلاً'
                  : 'الأقدم أولاً'}
            </button>

            {compareIds.length > 0 ? (
              <button
                type='button'
                onClick={() => setCompareOpen(true)}
                className='px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl sm:rounded-2xl text-[11px] sm:text-sm font-bold sm:font-extrabold bg-sky-600 hover:bg-sky-500 text-white transition cursor-pointer shrink-0 inline-flex items-center justify-center gap-1 whitespace-nowrap'
              >
                <Scale className='w-3.5 h-3.5 sm:w-4 sm:h-4' />
                <span>مقارنة ({compareIds.length})</span>
              </button>
            ) : null}

            {(searchQuery ||
              categoryFilter !== 'all' ||
              moodFilter !== 'all' ||
              timeFilter !== 'all') && (
              <button
                type='button'
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('all');
                  setMoodFilter('all');
                  setTimeFilter('all');
                  showToast('تمت إعادة ضبط الفلاتر');
                }}
                className='px-2.5 sm:px-3.5 py-2 sm:py-2.5 rounded-xl sm:rounded-2xl text-[11px] sm:text-xs font-bold bg-white/[0.07] hover:bg-white/[0.14] text-slate-200 border border-white/10 transition cursor-pointer shrink-0 whitespace-nowrap'
              >
                إعادة ضبط
              </button>
            )}
          </div>
        </div>

        {/* مواضيع العروض + الفترة + نمط العرض */}

        {/* <div className='flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/[0.07]'> */}
        {/* ======= */}
        {/* ======= */}
        {/* ======= */}
        {/* ======= */}
        {/* <div className='flex flex-wrap items-center gap-1.5'>
            <span className='text-[11px] font-bold text-slate-400 ml-1'>
              اختار حسب مزاجك:
            </span>
            {(
              [
                { key: 'all', label: 'كل العروض' },
                { key: 'deals', label: 'عروض وخصومات' },
                { key: 'nearby', label: 'محلات قريبة' },
                { key: 'popular', label: 'الأكثر رواجاً' },
                { key: 'fresh', label: 'نزل هذا الأسبوع' },
              ] as { key: MoodFilterKey; label: string }[]
            ).map((m) => (
              <button
                key={m.key}
                type='button'
                onClick={() => setMoodFilter(m.key)}
                className={`px-3 py-1 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  moodFilter === m.key
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-slate-950/70 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div> */}
        {/* ==== */}
        {/* ==== */}
        {/* ==== */}
        {/* ==== */}
        {/* مواضيع العروض + الفترة + نمط العرض */}

        <div className='flex items-center justify-between gap-2 pt-2 border-t border-white/[0.07]'>
          {/* ==== */}
          <div className='flex items-center justify-between w-full gap-1.5 overflow-x-auto no-scrollbar'>
            <div className='flex items-center gap-1 sm:gap-1.5 shrink-0'>
              {(
                [
                  { key: 'all', label: 'الكل' },
                  { key: 'today', label: 'اليوم' },
                  { key: 'week', label: 'الأسبوع' },
                  { key: 'month', label: 'الشهر' },
                ] as { key: TimeFilterKey; label: string }[]
              ).map((tf) => (
                <button
                  key={tf.key}
                  type='button'
                  onClick={() => setTimeFilter(tf.key)}
                  className={`px-2 sm:px-2.5 py-1 rounded-lg text-[10.5px] sm:text-[11px] font-bold border transition cursor-pointer whitespace-nowrap ${
                    timeFilter === tf.key
                      ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                      : 'bg-slate-950/60 border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>
            {/* =============== */}
            {/* =============== */}
            {/* =============== */}
            {/* =============== */}
            {/* =============== */}
            {/* =============== */}
            {/* =============== */}

            {/* تبديل نمط العرض */}
            <div className='flex items-center gap-0.5 sm:gap-1 bg-slate-950/80 border border-white/10 rounded-lg sm:rounded-xl p-0.5 shrink-0'>
              {/* ==== */}
              {/* ==== */}
              {/* ==== */}
              {/* ==== */}
              <button
                type='button'
                onClick={() => setViewMode('showcase')}
                title='عرض حيوي متكامل'
                className={`p-1.5 sm:p-2 rounded-lg transition cursor-pointer ${
                  viewMode === 'showcase'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Layers className='w-3.5 h-3.5 sm:w-4 sm:h-4' />
              </button>
              <button
                type='button'
                onClick={() => setViewMode('compact')}
                title='عرض عروض مضغوط سريع'
                className={`p-1.5 sm:p-2 rounded-lg transition cursor-pointer ${
                  viewMode === 'compact'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Compass className='w-3.5 h-3.5 sm:w-4 sm:h-4' />
              </button>
              {/* ===== */}
              {/* ===== */}
              {/* ===== */}
              {/* ===== */}
              {/* ===== */}
              {/* <button
                type='button'
                onClick={() => setViewMode('grid')}
                title='عرض شبكي سريع'
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <LayoutGrid className='w-3.5 h-3.5' />
              </button> */}
            </div>
          </div>
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
          {/* =============== */}
        </div>
      </div>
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
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}

      {/* شريط أدوات صندوق السكرول المحكوم + مؤشر تقدم القراءة */}
      {!loading && !errorMsg && paginatedAds.length > 0 ? (
        <div className='rounded-2xl bg-slate-900/90 border border-white/10 px-4 py-3 space-y-2.5'>
          <div className='flex flex-wrap items-center justify-between gap-2 text-xs'>
            <div className='flex items-center gap-2 font-bold text-slate-200'>
              <span>
                عرض {startIndex + 1}–{endIndex} من {totalItems}
              </span>
              <span className='text-slate-600'>•</span>
              <span className='text-emerald-300'>
                شاهدت {seenInCurrentPageCount} من {paginatedAds.length} في هذه
                الصفحة
              </span>
            </div>

            <div className='flex flex-wrap items-center gap-2'>
              <button
                type='button'
                onClick={jumpToUnseenAd}
                className='px-3 py-1 rounded-xl text-[11px] font-extrabold bg-white/[0.06] hover:bg-white/[0.12] text-sky-200 border border-white/10 transition cursor-pointer inline-flex items-center gap-1'
              >
                <Eye className='w-3.5 h-3.5 text-sky-400' />
                <span>القفز لإعلان جديد</span>
              </button>

              <button
                type='button'
                onClick={() => {
                  setAutoTourActive((prev) => {
                    const next = !prev;
                    showToast(
                      next
                        ? 'بدأ التشغيل التلقائي للجولة داخل الصندوق'
                        : 'تم إيقاف الجولة التلقائية',
                    );
                    return next;
                  });
                }}
                className={`px-3 py-1 rounded-xl text-[11px] font-extrabold border transition cursor-pointer inline-flex items-center gap-1 ${
                  autoTourActive
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                    : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/30 text-emerald-200'
                }`}
              >
                {autoTourActive ? (
                  <>
                    <Pause className='w-3 h-3' />
                    <span>إيقاف الجولة</span>
                  </>
                ) : (
                  <>
                    <Play className='w-3 h-3' />
                    <span>جولة تلقائية</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className='h-1.5 w-full rounded-full bg-slate-800 overflow-hidden'>
            <div
              className={`h-full bg-gradient-to-l from-emerald-400 to-sky-400 ${
                autoTourActive
                  ? 'transition-none'
                  : 'transition-[width] duration-75'
              }`}
              style={{ width: `${scrollProgress}%` }}
            />
          </div>
        </div>
      ) : null}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}
      {/* =============== */}

      {/* حالة التحميل / الخطأ / لا توجد نتائج */}
      {loading ? (
        <div className='rounded-3xl bg-slate-900/80 border border-white/10 p-10 text-center space-y-2'>
          <Zap className='w-7 h-7 text-emerald-400 mx-auto animate-spin' />
          <p className='text-sm font-bold text-slate-200'>
            جاري تجهيز أحدث الإعلانات والعروض لك...
          </p>
        </div>
      ) : errorMsg ? (
        <div className='rounded-3xl bg-rose-950/45 border border-rose-500/35 p-6 text-center space-y-2'>
          <p className='text-sm font-bold text-rose-200'>
            تعذر تحميل الإعلانات: {errorMsg}
          </p>
          <button
            type='button'
            onClick={() => void loadDirectoryAds()}
            className='px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-extrabold text-white cursor-pointer'
          >
            إعادة المحاولة
          </button>
        </div>
      ) : paginatedAds.length === 0 ? (
        <div className='rounded-3xl bg-slate-900/80 border border-white/10 p-10 text-center space-y-3'>
          <p className='text-sm font-bold text-slate-300'>
            لا توجد إعلانات مطابقة للفلاتر المختارة حالياً.
          </p>
          <button
            type='button'
            onClick={() => {
              setSearchQuery('');
              setCategoryFilter('all');
              setMoodFilter('all');
              setTimeFilter('all');
            }}
            className='px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white cursor-pointer'
          >
            عرض جميع الإعلانات
          </button>
        </div>
      ) : (
        // ===============
        // ===============
        // ===============
        // ===============
        /* حاوية سكرول محكومة بارتفاع مريح حتى لا يضطر العميل للنزول الطويل في الصفحة */
        <div className='relative rounded-3xl bg-slate-950/60 border border-white/10 p-3 sm:p-4 shadow-2xl'>
          <div
            ref={scrollContainerRef}
            onScroll={handleContainerScroll}
            className='ads-custom-scroll max-h-[410px] sm:max-h-[450px] overflow-y-auto pl-1.5 space-y-4'
          >
            <div
              className={
                viewMode === 'grid'
                  ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                  : 'flex flex-col gap-4'
              }
            >
              {paginatedAds.map((ad, idx) => {
                const imgs = ad.images;
                const activeImgIdx =
                  imgs.length > 0
                    ? (cardImageIndexes[ad.id] ?? 0) % imgs.length
                    : 0;
                const currentImg = imgs[activeImgIdx] || null;
                const tilt = cardTilts[ad.id];
                const isFav = favoriteIds.includes(ad.id);
                const isLiked = likedIds.includes(ad.id);
                const isCompared = compareIds.includes(ad.id);
                const isPulsing = pulseId === ad.id;
                const waHref = buildWhatsappHref(ad);
                const adComments = commentsByAd[ad.id] || [];
                // ====
                // ====
                // ====
                // ====
                // ====
                // ====
                // ====
                return (
                  <article
                    key={ad.id}
                    ref={(el) => {
                      cardRefs.current[ad.id] = el;
                    }}
                    data-ad-id={ad.id}
                    onPointerMove={(e) => handleCardPointerMove(e, ad.id)}
                    onPointerLeave={() => resetCardPointer(ad.id)}
                    style={{
                      animationDelay: `${Math.min(idx, 6) * 45}ms`,
                      transform: tilt
                        ? `perspective(900px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`
                        : undefined,
                      backgroundImage: tilt
                        ? `radial-gradient(circle at ${tilt.x.toFixed(0)}% ${tilt.y.toFixed(0)}%, rgba(16, 185, 129, 0.14), transparent 55%)`
                        : undefined,
                    }}
                    className={`ad-card-enter rounded-3xl bg-slate-900/90 border transition-all duration-200 ${
                      ad.isSponsor
                        ? 'border-amber-400/35 hover:border-amber-300/65 ad-pulse-glow'
                        : 'border-white/10 hover:border-emerald-400/45'
                    } ${isPulsing ? 'ring-2 ring-emerald-400/70' : ''} ${
                      viewMode === 'compact' ? 'p-3.5' : 'p-4 sm:p-5'
                    }`}
                  >
                    <div
                      className={`flex gap-4 ${
                        viewMode === 'grid'
                          ? 'flex-col'
                          : 'flex-col md:flex-row items-stretch md:items-center'
                      }`}
                    >
                      {/* =========== */}
                      {/* =========== */}
                      {/* =========== */}
                      {/* =========== */}
                      {/* =========== */}
                      {/* معرض صور ثابت الأبعاد يعرض الصورة كاملة بدون قص */}
                      <div
                        className={`shrink-0 space-y-2 ${
                          viewMode === 'grid'
                            ? 'w-full'
                            : viewMode === 'compact'
                              ? 'w-full md:w-44'
                              : 'w-full md:w-60'
                        }`}
                      >
                        {/* === */}
                        {/* === */}
                        {/* === */}
                        {/* === */}
                        <div
                          onTouchStart={(e) => {
                            e.stopPropagation();
                            triggerTouchCalmPause?.();
                            cardTouchRef.current = {
                              id: ad.id,
                              startX: e.touches[0]?.clientX ?? null,
                              didSwipe: false,
                            };
                          }}
                          onTouchMove={(e) => {
                            triggerTouchCalmPause?.();
                            const state = cardTouchRef.current;
                            if (
                              !state ||
                              state.id !== ad.id ||
                              state.startX === null
                            )
                              return;
                            const currentX =
                              e.touches[0]?.clientX ?? state.startX;
                            if (Math.abs(currentX - state.startX) > 12) {
                              state.didSwipe = true;
                            }
                          }}
                          onTouchEnd={(e) => {
                            e.stopPropagation();
                            triggerTouchCalmPause?.();
                            const state = cardTouchRef.current;
                            if (
                              !state ||
                              state.id !== ad.id ||
                              state.startX === null
                            )
                              return;
                            const endX =
                              e.changedTouches[0]?.clientX ?? state.startX;
                            const diff = endX - state.startX;
                            if (Math.abs(diff) > 30 && imgs.length > 1) {
                              state.didSwipe = true;
                              setAdImg(
                                ad.id,
                                diff > 0 ? activeImgIdx - 1 : activeImgIdx + 1,
                                imgs.length,
                              );
                            }
                            state.startX = null;
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            const state = cardTouchRef.current;
                            if (state?.id === ad.id && state.didSwipe) {
                              state.didSwipe = false;
                              return;
                            }
                            setQuickPeekAdId(ad.id);
                          }}
                          className={`relative w-full rounded-2xl bg-slate-950/95 border border-white/10 flex items-center justify-center p-2 overflow-hidden cursor-pointer group touch-pan-y select-none ${
                            viewMode === 'compact' ? 'h-32' : 'h-44 sm:h-48'
                          }`}
                        >
                          {/* === */}
                          {/* === */}
                          {/* === */}
                          {/* === */}
                          {currentImg ? (
                            <Image
                              src={currentImg}
                              alt={ad.title}
                              width={600}
                              height={400}
                              sizes='(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 360px'
                              loading='lazy'
                              decoding='async'
                              draggable={false}
                              className='w-full h-full max-w-full max-h-full object-contain select-none will-change-transform transition-transform duration-300 ease-out sm:group-hover:scale-[1.03]'
                            />
                          ) : (
                            <div className='text-center space-y-1 text-slate-500'>
                              <Store className='w-7 h-7 mx-auto text-emerald-400/60' />
                              <span className='text-[11px] font-bold block'>
                                {ad.storeName}
                              </span>
                            </div>
                          )}
                          {/* ================ */}
                          {/* ================ */}
                          {/* ================ */}
                          {/* ================ */}
                          {/* ================ */}
                          {/* ================ */}
                          {/* ================ */}
                          {/* ================ */}
                          {/* ================ */}
                          {imgs.length > 1 ? (
                            <>
                              <button
                                type='button'
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setAdImg(
                                    ad.id,
                                    activeImgIdx - 1,
                                    imgs.length,
                                  );
                                }}
                                aria-label='الصورة السابقة'
                                className='absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/15 cursor-pointer'
                              >
                                <ChevronRight className='w-3.5 h-3.5' />
                              </button>
                              <button
                                type='button'
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setAdImg(
                                    ad.id,
                                    activeImgIdx + 1,
                                    imgs.length,
                                  );
                                }}
                                aria-label='الصورة التالية'
                                className='absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/15 cursor-pointer'
                              >
                                <ChevronLeft className='w-3.5 h-3.5' />
                              </button>
                              <span className='absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/75 text-white text-[10px] font-bold'>
                                {activeImgIdx + 1} / {imgs.length}
                              </span>
                            </>
                          ) : null}
                        </div>

                        {/* شريط مصغرات الصور عند وجود أكثر من صورة */}
                        {imgs.length > 1 ? (
                          <div className='flex items-center gap-1.5 overflow-x-auto pb-0.5'>
                            {imgs.map((imgUrl, i) => (
                              <button
                                key={`${ad.id}-thumb-${i}`}
                                type='button'
                                onClick={() => setAdImg(ad.id, i, imgs.length)}
                                className={`w-11 h-11 rounded-lg bg-slate-950 border p-0.5 shrink-0 overflow-hidden transition cursor-pointer ${
                                  i === activeImgIdx
                                    ? 'border-emerald-400 scale-105'
                                    : 'border-white/10 opacity-65 hover:opacity-100'
                                }`}
                              >
                                <Image
                                  src={imgUrl}
                                  alt={`${ad.title} ${i + 1}`}
                                  width={600}
                                  height={400}
                                  sizes='(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 320px'
                                  loading='lazy'
                                  decoding='async'
                                  draggable={false}
                                  className='w-full h-full max-w-full max-h-full object-contain select-none'
                                />
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      {/* =========== */}
                      {/* =========== */}
                      {/* =========== */}
                      {/* =========== */}
                      {/* =========== */}
                      {/* =========== */}
                      {/* =========== */}
                      {/* =========== */}
                      {/* =========== */}
                      {/* =========== */}

                      {/* تفاصيل الإعلان وأزرار التفاعل والتواصل */}
                      <div className='flex-1 min-w-0 space-y-2.5'>
                        <div className='flex flex-wrap items-center justify-between gap-2'>
                          <div className='flex flex-wrap items-center gap-1.5'>
                            <span className='text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-white/[0.07] text-slate-200'>
                              #{startIndex + idx + 1}
                            </span>

                            <span
                              className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                                ad.isSponsor
                                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/35'
                                  : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
                              }`}
                            >
                              {ad.isSponsor ? 'راعي مميز' : 'إعلان عرض'}
                            </span>

                            {ad.promoBadge ? (
                              <span className='text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-200 border border-rose-400/35'>
                                {ad.promoBadge}
                              </span>
                            ) : null}

                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                                ad.isActive
                                  ? 'bg-sky-500/15 text-sky-200 border-sky-400/30'
                                  : 'bg-slate-800 text-slate-400 border-white/10'
                              }`}
                            >
                              {ad.isActive ? 'متاح للطلب الآن' : 'مؤقت'}
                            </span>
                          </div>

                          <span className='text-[11px] text-slate-400'>
                            {formattedDate(ad.createdAt)}
                          </span>
                        </div>

                        <div className='flex flex-wrap items-baseline justify-between gap-2'>
                          <button
                            type='button'
                            onClick={() => setQuickPeekAdId(ad.id)}
                            className='text-right text-base sm:text-lg font-black text-white hover:text-emerald-300 transition cursor-pointer'
                          >
                            {ad.title}
                          </button>
                          <span className='text-xs font-extrabold text-emerald-300'>
                            {ad.storeName}
                          </span>
                        </div>

                        {ad.description ? (
                          <p
                            className={`text-xs sm:text-sm text-slate-300 leading-relaxed ${
                              viewMode === 'compact'
                                ? 'line-clamp-2'
                                : 'line-clamp-3'
                            }`}
                          >
                            {ad.description}
                          </p>
                        ) : null}

                        <div className='flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400'>
                          <span>{ad.locationText}</span>
                          {/* <div className='flex flex-wrap items-center gap-1.5'>
                            {ad.placements.slice(0, 3).map((p) => (
                              <span
                                key={p}
                                className='text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-950/80 border border-white/10 text-slate-300'
                              >
                                {getFriendlyPlacementLabel(p)}
                              </span>
                            ))}
                          </div> */}
                        </div>

                        {/* شريط التفاعل والتواصل والمقارنة والمفضلة */}
                        <div className='pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2'>
                          <div className='flex flex-wrap items-center gap-1.5'>
                            <button
                              type='button'
                              onClick={() => void handleLikeAd(ad)}
                              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer inline-flex items-center gap-1 ${
                                isLiked
                                  ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                                  : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-slate-200'
                              }`}
                            >
                              <Heart
                                className={`w-3.5 h-3.5 ${
                                  isLiked
                                    ? 'fill-rose-400 text-rose-400'
                                    : 'text-rose-300'
                                }`}
                              />
                              <span>{ad.likesCount}</span>
                            </button>

                            <button
                              type='button'
                              onClick={() => void toggleCommentsDrawer(ad.id)}
                              className='px-2.5 py-1.5 rounded-xl text-xs font-bold bg-blue-500/15 hover:bg-blue-500/25 border border-blue-400/30 text-blue-200 transition cursor-pointer inline-flex items-center gap-1'
                            >
                              <MessageSquare className='w-3.5 h-3.5 text-blue-300' />
                              <span>{ad.commentsCount}</span>
                            </button>

                            <button
                              type='button'
                              onClick={() => toggleFavorite(ad)}
                              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer inline-flex items-center gap-1 ${
                                isFav
                                  ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                                  : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-slate-200'
                              }`}
                            >
                              <Bookmark
                                className={`w-3.5 h-3.5 ${
                                  isFav
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-amber-300'
                                }`}
                              />
                              <span>{isFav ? 'محفوظ' : 'حفظ'}</span>
                            </button>

                            <button
                              type='button'
                              onClick={() => toggleCompareAd(ad.id)}
                              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer inline-flex items-center gap-1 ${
                                isCompared
                                  ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                                  : 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-slate-300'
                              }`}
                            >
                              {isCompared ? (
                                <Check className='w-3.5 h-3.5' />
                              ) : (
                                <Scale className='w-3.5 h-3.5' />
                              )}
                              <span>قارن</span>
                            </button>
                          </div>

                          <div className='flex flex-wrap items-center gap-1.5'>
                            {ad.phone ? (
                              <button
                                type='button'
                                onClick={() =>
                                  void handleCopyText(ad.phone, 'رقم الهاتف')
                                }
                                title='نسخ الرقم'
                                className='p-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-slate-300 transition cursor-pointer'
                              >
                                <Copy className='w-3.5 h-3.5' />
                              </button>
                            ) : null}

                            {waHref ? (
                              <a
                                href={waHref}
                                target='_blank'
                                rel='noopener noreferrer'
                                onClick={() =>
                                  void recordMetric(ad.id, 'click')
                                }
                                className='px-3 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white transition inline-flex items-center gap-1'
                              >
                                <MessageCircle className='w-3.5 h-3.5' />
                                <span>واتساب</span>
                              </a>
                            ) : null}

                            {ad.phone ? (
                              <a
                                href={`tel:${ad.phone}`}
                                onClick={() =>
                                  void recordMetric(ad.id, 'click')
                                }
                                className='px-3 py-1.5 rounded-xl text-xs font-extrabold bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-white transition inline-flex items-center gap-1'
                              >
                                <Phone className='w-3.5 h-3.5 text-emerald-300' />
                                <span>اتصال</span>
                              </a>
                            ) : null}
                          </div>
                        </div>

                        {/* درج الكومنتات المدمج لكل إعلان */}
                        {openCommentsAdId === ad.id ? (
                          <div className='mt-3 rounded-2xl bg-slate-950/90 border border-white/10 p-3 space-y-2.5 ad-card-enter'>
                            <div className='flex items-center justify-between'>
                              <span className='text-xs font-extrabold text-sky-300'>
                                أسئلة وتعليقات العملاء
                              </span>
                              <button
                                type='button'
                                onClick={() => setOpenCommentsAdId(null)}
                                className='p-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 cursor-pointer'
                              >
                                <X className='w-3.5 h-3.5' />
                              </button>
                            </div>

                            <form
                              onSubmit={(e) => void handleAddComment(e, ad.id)}
                              className='flex flex-col sm:flex-row gap-2'
                            >
                              <input
                                type='text'
                                value={commentAuthor}
                                onChange={(e) =>
                                  setCommentAuthor(e.target.value)
                                }
                                placeholder='اسمك (اختياري)'
                                maxLength={40}
                                className='sm:w-36 px-3 py-1.5 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                              />
                              <input
                                type='text'
                                value={commentText}
                                onChange={(e) => setCommentText(e.target.value)}
                                placeholder='اكتب سؤالك أو تعليقك على العرض...'
                                maxLength={450}
                                className='flex-1 px-3 py-1.5 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                              />
                              <button
                                type='submit'
                                disabled={
                                  submittingComment || !commentText.trim()
                                }
                                className='px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45'
                              >
                                <Send className='w-3.5 h-3.5' />
                                <span>
                                  {submittingComment ? 'إرسال...' : 'إرسال'}
                                </span>
                              </button>
                            </form>

                            {loadingCommentsId === ad.id ? (
                              <p className='text-xs text-slate-400 text-center py-2'>
                                جاري تحميل التعليقات...
                              </p>
                            ) : adComments.length === 0 ? (
                              <p className='text-xs text-slate-500 text-center py-2'>
                                لا توجد تعليقات بعد — كن أول من يعلق!
                              </p>
                            ) : (
                              <div className='space-y-1.5 max-h-44 overflow-y-auto pr-1'>
                                {adComments.map((c) => (
                                  <div
                                    key={c.id}
                                    className='rounded-xl bg-slate-900 border border-white/[0.06] p-2.5 space-y-1 text-xs'
                                  >
                                    <div className='flex items-center justify-between'>
                                      <span className='font-extrabold text-white'>
                                        {c.author_name || 'زائر وصلني ناو'}
                                      </span>
                                      <span className='text-[10px] text-slate-500'>
                                        {formattedDate(c.created_at)}
                                      </span>
                                    </div>
                                    <p className='text-slate-200'>
                                      {c.comment_text}
                                    </p>
                                    {c.admin_reply ? (
                                      <div className='rounded-lg bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1.5 text-[11px] text-emerald-200'>
                                        <strong>رد الإدارة:</strong>{' '}
                                        {c.admin_reply}
                                      </div>
                                    ) : null}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* كارت مكافأة إتمام الجولة عند الوصول لنهاية السكرول */}
            {reachedScrollEnd ? (
              <div className='rounded-3xl bg-gradient-to-l from-emerald-950/70 via-slate-900 to-sky-950/60 border border-emerald-400/30 p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-3 ad-card-enter'>
                <div className='flex items-center gap-3 text-center sm:text-right'>
                  <div className='p-2.5 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 shrink-0'>
                    <Trophy className='w-5 h-5' />
                  </div>
                  <div>
                    <p className='text-sm font-black text-white'>
                      أحسنت! وصلت لنهاية عروض هذه الصفحة
                    </p>
                    <p className='text-xs text-slate-300'>
                      تقدر تراجع المحفوظات في المفضلة، أو تبدأ من الأول، أو
                      تنتقل للصفحة التالية.
                    </p>
                  </div>
                </div>

                <div className='flex flex-wrap items-center gap-2 shrink-0'>
                  <button
                    type='button'
                    onClick={scrollBoxToTop}
                    className='px-3.5 py-2 rounded-xl text-xs font-extrabold bg-white/10 hover:bg-white/15 text-white transition cursor-pointer inline-flex items-center gap-1'
                  >
                    <RotateCcw className='w-3.5 h-3.5' />
                    <span>لفّ من الأول</span>
                  </button>
                  {safePage < totalPages ? (
                    <button
                      type='button'
                      onClick={goNextPage}
                      className='px-4 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer'
                    >
                      الصفحة التالية
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          {/* زر العودة لأول الإعلانات داخل صندوق السكرول */}
          {showScrollTopBtn ? (
            <button
              type='button'
              onClick={scrollBoxToTop}
              aria-label='العودة لأول الإعلانات'
              className='absolute bottom-5 left-5 z-20 p-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white shadow-xl border border-emerald-300/30 transition cursor-pointer ad-card-enter'
            >
              <ArrowUp className='w-4 h-4' />
            </button>
          ) : null}
        </div>
      )}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* ============== */}
      {/* موديل المعاينة السريعة لإعلان واحد عبر createPortal */}
      {quickPeekAd && typeof document !== 'undefined'
        ? createPortal(
            <div
              dir='rtl'
              onClick={() => setQuickPeekAdId(null)}
              className='fixed inset-0 z-[9999] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 pt-20'
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className='w-full max-w-[360px] sm:max-w-[440px] max-h-[calc(100dvh-6.5rem)] rounded-2xl bg-slate-900 border border-sky-400/25 shadow-2xl p-3.5 flex flex-col gap-3 overflow-y-auto ad-card-enter'
              >
                {/* هيدر الموديل + زر خروج واضح */}
                <div className='flex items-center justify-between gap-2 pb-2 border-b border-white/10 shrink-0'>
                  <div className='min-w-0'>
                    <span className='inline-block px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/25 text-sky-200 text-[10px] font-bold mb-0.5'>
                      معاينة سريعة للعرض
                    </span>
                    <h3 className='text-xs sm:text-sm font-extrabold text-white truncate'>
                      {quickPeekAd.title ||
                        quickPeekAd.storeName ||
                        'تفاصيل العرض'}
                    </h3>
                  </div>

                  <button
                    type='button'
                    onClick={() => setQuickPeekAdId(null)}
                    aria-label='إغلاق المعاينة السريعة'
                    title='إغلاق'
                    className='px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 border border-rose-300/30 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer shadow-lg transition shrink-0'
                  >
                    <X className='w-4 h-4 stroke-[2.5]' />
                    <span>خروج</span>
                  </button>
                </div>

                {/* صور العرض مع التقليب بدون قص */}
                {(() => {
                  const rawList = Array.isArray(quickPeekAd.images)
                    ? quickPeekAd.images
                    : [];
                  const normalizedList = rawList
                    .map((item: unknown) => {
                      if (typeof item === 'string') return item.trim();
                      if (item && typeof item === 'object') {
                        const obj = item as Record<string, unknown>;
                        const candidate =
                          obj.url ||
                          obj.image_url ||
                          obj.publicUrl ||
                          obj.public_url ||
                          obj.src;
                        return typeof candidate === 'string'
                          ? candidate.trim()
                          : '';
                      }
                      return '';
                    })
                    .filter(Boolean);

                  if (normalizedList.length === 0) return null;

                  const safeIdx = Math.min(
                    peekImgIdx,
                    normalizedList.length - 1,
                  );
                  const currentSrc = normalizedList[safeIdx];

                  // ======
                  // ======
                  // ======
                  // ======
                  // ======
                  // ======
                  // ======
                  // ======
                  // ====== معرض صور QuickPeek مع Next Image + سحب التاتش ======
                  return (
                    <div className='space-y-2 shrink-0'>
                      <div
                        onTouchStart={(e) => {
                          e.stopPropagation();
                          triggerTouchCalmPause?.();
                          peekDidSwipeRef.current = false;
                          peekTouchStartXRef.current =
                            e.touches[0]?.clientX ?? null;
                        }}
                        onTouchMove={(e) => {
                          triggerTouchCalmPause?.();
                          if (peekTouchStartXRef.current === null) return;
                          const currentX =
                            e.touches[0]?.clientX ?? peekTouchStartXRef.current;
                          if (
                            Math.abs(currentX - peekTouchStartXRef.current) > 12
                          ) {
                            peekDidSwipeRef.current = true;
                          }
                        }}
                        onTouchEnd={(e) => {
                          e.stopPropagation();
                          triggerTouchCalmPause?.();
                          if (peekTouchStartXRef.current === null) return;
                          const endX =
                            e.changedTouches[0]?.clientX ??
                            peekTouchStartXRef.current;
                          const diff = endX - peekTouchStartXRef.current;
                          if (
                            Math.abs(diff) > 30 &&
                            normalizedList.length > 1
                          ) {
                            peekDidSwipeRef.current = true;
                            setPeekImgIdx((prev) =>
                              diff > 0
                                ? (prev - 1 + normalizedList.length) %
                                  normalizedList.length
                                : (prev + 1) % normalizedList.length,
                            );
                          }
                          peekTouchStartXRef.current = null;
                        }}
                        className='relative w-full h-[210px] sm:h-[250px] rounded-xl bg-slate-950 border border-white/10 overflow-hidden flex items-center justify-center touch-pan-y select-none'
                      >
                        <Image
                          key={`${currentSrc}-${safeIdx}`}
                          src={currentSrc}
                          alt={quickPeekAd.title || 'صورة العرض'}
                          fill
                          sizes='(max-width: 640px) 100vw, 640px'
                          priority
                          decoding='async'
                          draggable={false}
                          className='object-contain p-1.5 select-none'
                        />

                        {normalizedList.length > 1 ? (
                          <>
                            <button
                              type='button'
                              onClick={(e) => {
                                e.stopPropagation();
                                setPeekImgIdx(
                                  (prev) =>
                                    (prev - 1 + normalizedList.length) %
                                    normalizedList.length,
                                );
                              }}
                              aria-label='الصورة السابقة'
                              className='absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-sky-300/30 text-sky-200 cursor-pointer shadow-md transition z-10'
                            >
                              <ChevronRight className='w-4 h-4' />
                            </button>

                            <button
                              type='button'
                              onClick={(e) => {
                                e.stopPropagation();
                                setPeekImgIdx(
                                  (prev) => (prev + 1) % normalizedList.length,
                                );
                              }}
                              aria-label='الصورة التالية'
                              className='absolute left-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-slate-900/90 hover:bg-slate-800 border border-sky-300/30 text-sky-200 cursor-pointer shadow-md transition z-10'
                            >
                              <ChevronLeft className='w-4 h-4' />
                            </button>
                          </>
                        ) : null}

                        <span className='absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-slate-950/85 border border-white/10 text-cyan-200 text-[10px] font-bold tabular-nums z-10'>
                          {safeIdx + 1} / {normalizedList.length}
                        </span>
                      </div>

                      {normalizedList.length > 1 ? (
                        <div className='flex items-center justify-center gap-1.5 overflow-x-auto pb-0.5'>
                          {normalizedList.map((src, idx) => (
                            <button
                              key={`${src}-${idx}`}
                              type='button'
                              onClick={() => setPeekImgIdx(idx)}
                              className={`relative w-10 h-10 rounded-lg overflow-hidden border shrink-0 cursor-pointer transition bg-slate-950 flex items-center justify-center ${
                                idx === safeIdx
                                  ? 'border-emerald-400 ring-1 ring-emerald-400'
                                  : 'border-white/15 opacity-60 hover:opacity-100'
                              }`}
                            >
                              <Image
                                src={src}
                                alt={`صورة ${idx + 1}`}
                                fill
                                sizes='40px'
                                loading='lazy'
                                decoding='async'
                                draggable={false}
                                className='object-contain p-0.5 select-none'
                              />
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })()}
                {/* =========== */}
                {/* =========== */}
                {/* =========== */}
                {/* =========== */}
                {/* =========== */}
                {/* =========== */}
                {/* بيانات العرض والوصف */}
                <div className='rounded-xl bg-slate-950/75 border border-white/[0.07] p-3 space-y-1.5'>
                  <div className='flex flex-wrap items-center justify-between gap-2 text-[11px]'>
                    {quickPeekAd.storeName ? (
                      <span className='font-bold text-teal-300'>
                        {quickPeekAd.storeName}
                      </span>
                    ) : null}

                    {quickPeekAd.promoBadge ? (
                      <span className='px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-300/25 text-amber-200 text-[10px] font-bold'>
                        {quickPeekAd.promoBadge}
                      </span>
                    ) : null}
                  </div>

                  {quickPeekAd.description ? (
                    <p className='text-xs text-slate-200/90 leading-relaxed whitespace-pre-line break-words'>
                      {quickPeekAd.description}
                    </p>
                  ) : null}

                  <div className='text-[11px] text-teal-200/80 flex items-center gap-1.5 pt-0.5'>
                    {quickPeekAd.isOnline ? (
                      <>
                        <Globe className='w-3.5 h-3.5 text-sky-300 shrink-0' />
                        <span className='truncate'>
                          أونلاين • {quickPeekAd.locationText || 'توصيل محلي'}
                        </span>
                      </>
                    ) : (
                      <>
                        <MapPin className='w-3.5 h-3.5 text-emerald-300 shrink-0' />
                        <span className='truncate'>
                          {quickPeekAd.locationText || 'داخل القرية'}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* أزرار الإعجاب والمفضلة والتواصل السريع */}
                <div className='flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/10 shrink-0'>
                  <button
                    type='button'
                    onClick={() => void handleLikeAd(quickPeekAd)}
                    className='px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-rose-500/20 border border-rose-400/35 text-rose-200 cursor-pointer transition'
                  >
                    إعجاب ({quickPeekAd.likesCount})
                  </button>
                  <button
                    type='button'
                    onClick={() => toggleFavorite(quickPeekAd)}
                    className='px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-amber-500/20 border border-amber-400/35 text-amber-200 cursor-pointer transition'
                  >
                    {favoriteIds.includes(quickPeekAd.id)
                      ? 'في المفضلة'
                      : 'للمفضلة'}
                  </button>

                  {buildWhatsappHref(quickPeekAd) ? (
                    <a
                      href={buildWhatsappHref(quickPeekAd) || '#'}
                      target='_blank'
                      rel='noopener noreferrer'
                      onClick={() => void recordMetric(quickPeekAd.id, 'click')}
                      className='flex-1 min-w-[100px] px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center justify-center gap-1 transition shadow-md'
                    >
                      <MessageCircle className='w-3.5 h-3.5' />
                      <span>واتساب</span>
                    </a>
                  ) : null}
                  {quickPeekAd.phone ? (
                    <a
                      href={`tel:${quickPeekAd.phone}`}
                      onClick={() => void recordMetric(quickPeekAd.id, 'click')}
                      className='flex-1 min-w-[90px] px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold bg-white/10 hover:bg-white/15 border border-white/10 text-white inline-flex items-center justify-center gap-1 transition'
                    >
                      <Phone className='w-3.5 h-3.5 text-emerald-300' />
                      <span>اتصال</span>
                    </a>
                  ) : null}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* =================== */}
      {/* نافذة المقارنة السريعة بين الإعلانات المختارة */}
      {compareOpen && compareAds.length > 0
        ? (() => {
            const maxLikes = Math.max(
              ...compareAds.map((item) => item.likesCount ?? 0),
            );
            const maxComments = Math.max(
              ...compareAds.map((item) => item.commentsCount ?? 0),
            );
            const maxEngagement = Math.max(
              ...compareAds.map(
                (item) => (item.likesCount ?? 0) + (item.commentsCount ?? 0),
              ),
            );

            return (
              <div
                onClick={() => setCompareOpen(false)}
                className='fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center pt-14 sm:pt-20 pb-2.5 px-2.5 sm:p-4'
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className='w-full max-w-lg sm:max-w-4xl max-h-[calc(100dvh-4.25rem)] sm:max-h-[calc(100dvh-6.25rem)] overflow-y-auto rounded-2xl bg-slate-900/95 border border-sky-400/20 p-2.5 sm:p-3.5 space-y-2 shadow-2xl ad-card-enter'
                >
                  {/* شريط حالة المقارنة العلوي */}
                  <div className='flex items-center justify-between gap-1.5 border-b border-white/10 pb-2'>
                    <div className='flex items-center gap-1.5 min-w-0 flex-wrap'>
                      <span className='inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[10px] sm:text-[11px] font-black shrink-0'>
                        <Scale className='w-3 h-3 text-sky-400' />
                        <span>وضع المقارنة</span>
                      </span>
                      <span className='text-[10px] sm:text-xs font-extrabold text-slate-200 whitespace-nowrap'>
                        ({compareAds.length} / 3)
                      </span>
                    </div>

                    <div className='flex items-center gap-1 shrink-0'>
                      {compareAds.length < 3 ? (
                        <button
                          type='button'
                          onClick={() => {
                            setCompareOpen(false);
                            showToast('اختر إعلانًا إضافيًا لإضافته للمقارنة');
                          }}
                          className='px-2 py-1 rounded-lg text-[10px] font-bold bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-200 inline-flex items-center gap-0.5 cursor-pointer transition'
                        >
                          <Plus className='w-3 h-3' />
                          <span>إضافة</span>
                        </button>
                      ) : null}

                      <button
                        type='button'
                        onClick={() => {
                          setCompareIds([]);
                          setCompareOpen(false);
                        }}
                        className='px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 cursor-pointer transition'
                      >
                        مسح الكل
                      </button>

                      <button
                        type='button'
                        onClick={() => setCompareOpen(false)}
                        aria-label='إغلاق'
                        className='p-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer transition'
                      >
                        <X className='w-3.5 h-3.5' />
                      </button>
                    </div>
                  </div>

                  {/* شبكة كروت المقارنة */}
                  <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-2.5'>
                    {compareAds.map((cAd, idx) => (
                      <CompareAdCard
                        key={cAd.id}
                        cAd={cAd}
                        cardIndex={idx}
                        isTopEngagement={
                          maxEngagement > 0 &&
                          (cAd.likesCount ?? 0) + (cAd.commentsCount ?? 0) ===
                            maxEngagement
                        }
                        isTopLikes={
                          maxLikes > 0 && (cAd.likesCount ?? 0) === maxLikes
                        }
                        isTopComments={
                          maxComments > 0 &&
                          (cAd.commentsCount ?? 0) === maxComments
                        }
                        isFavorite={favoriteIds.includes(cAd.id)}
                        onLike={() => void handleLikeAd(cAd)}
                        onToggleFavorite={() => toggleFavorite(cAd)}
                        onRemove={() => toggleCompareAd(cAd.id)}
                        onRecordClick={(id) => {
                          void recordMetric(id, 'click');
                        }}
                        whatsappHref={buildWhatsappHref(cAd)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            );
          })()
        : null}
      {/* ============ */}

      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
      {/* ============ */}
    </section>
  );
  {
  }
}
