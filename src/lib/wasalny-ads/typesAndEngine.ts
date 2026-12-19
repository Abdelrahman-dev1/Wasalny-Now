// lib/wasalny-ads/typesAndEngine.ts

export type AdPlanTier = 'standard' | 'vip' | 'trial';
export type AdDurationType = 'weekly' | 'biweekly' | 'monthly' | 'custom';
export type AdScheduleMode = 'all_days' | 'specific_days';
export type AdLocationType = 'village_address' | 'online';
export type AdSubscriptionStatus =
  | 'active'
  | 'expiring_soon'
  | 'expired'
  | 'paused'
  | 'archived';

export type AdPlacementKey =
  | 'home'
  | 'profile'
  | 'searching_driver'
  | 'searching_orders'
  | 'trip_completed'
  | 'ad_details';

export interface CloudinaryAdImage {
  public_id: string;
  url: string;
  width?: number;
  height?: number;
}

export interface AdMerchantSubRow {
  id: string;
  village_id: string | null;
  merchant_name: string;
  store_name: string;
  phone: string;
  whatsapp_phone: string | null;
  location_type: AdLocationType;
  address_details: string | null;
  plan_tier: AdPlanTier;
  duration_type: AdDurationType;
  duration_days: number;
  schedule_mode: AdScheduleMode;
  active_days: number[]; // 0 = الأحد .. 5 = الجمعة .. 6 = السبت
  time_window_enabled: boolean;
  start_time_str: string | null; // "HH:MM"
  end_time_str: string | null;   // "HH:MM"
  starts_at: string;
  ends_at: string;
  subscription_status: AdSubscriptionStatus;
  total_amount: number;
  paid_amount: number;
  remaining_amount: number;
  payment_due_date: string | null;
  reminder_enabled: boolean;
  reminder_at: string | null;
  reminder_note: string | null;
  reminder_sent: boolean;
  reminder_sent_at: string | null;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdPaymentLogRow {
  id: string;
  subscription_id: string;
  amount: number;
  paid_at: string;
  payment_method: string;
  note: string | null;
  created_at: string;
}

export interface AdCampaignRow {
  id: string;
  subscription_id: string;
  title: string;
  display_order: number;
  promo_badge: string | null;
  hook_body: string;
  contact_phone: string;
  contact_whatsapp: string | null;
  whatsapp_preset_prefix: string;
  placements: AdPlacementKey[];
  priority_weight: number;
  slide_duration_sec: number;
  allow_comments: boolean;
  allow_reactions: boolean;
  images: CloudinaryAdImage[];
  is_active: boolean;
  is_paused_manual: boolean;
  is_archived: boolean;
  views_count: number;
  contact_clicks_count: number;
  likes_count: number;
  comments_count: number;
  created_at: string;
  updated_at: string;
}

export interface AdEngagementRow {
  id: string;
  campaign_id: string;
  engagement_type: 'like' | 'comment';
  author_name: string;
  comment_text: string | null;
  admin_reply: string | null;
  admin_replied_at: string | null;
  is_hidden: boolean;
  created_at: string;
}

export const AD_PLACEMENT_LABELS: Record<AdPlacementKey, string> = {
  home: 'الصفحة الأساسية',
  profile: 'صفحة البروفايل',
  searching_driver: 'جار البحث عن سائق',
  searching_orders: 'جار البحث عن أوردرات العميل',
  trip_completed: 'إنهاء الرحلة وتقييم السائق',
  ad_details: 'صفحة تفاصيل الإعلان',
};

export const AD_PLAN_CONFIG: Record<
  AdPlanTier,
  {
    labelAr: string;
    maxImages: number;
    defaultDurationSec: number;
    defaultPriority: number;
    allPlacements: boolean;
  }
> = {
  vip: {
    labelAr: 'باقة مميزة (VIP)',
    maxImages: 6,
    defaultDurationSec: 8,
    defaultPriority: 100,
    allPlacements: true,
  },
  standard: {
    labelAr: 'باقة عادية',
    maxImages: 3,
    defaultDurationSec: 6,
    defaultPriority: 50,
    allPlacements: false,
  },
  trial: {
    labelAr: 'تجربة محدودة',
    maxImages: 2,
    defaultDurationSec: 5,
    defaultPriority: 10,
    allPlacements: false,
  },
};

export function getDurationDaysByType(
  durationType: AdDurationType,
  customDays?: number,
): number {
  if (durationType === 'weekly') return 7;
  if (durationType === 'biweekly') return 15;
  if (durationType === 'monthly') return 30;
  return Math.max(1, Number(customDays) || 7);
}

function parseMinutes(hhmm: string | null): number | null {
  if (!hhmm) return null;
  const parts = hhmm.trim().split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

export function isCampaignDeliverableNow(
  campaign: AdCampaignRow,
  sub: AdMerchantSubRow | undefined,
  now: Date = new Date(),
): { deliverable: boolean; reason: string } {
  if (!sub) return { deliverable: false, reason: 'لا يوجد اشتراك مرتبط' };
  if (campaign.is_archived || sub.subscription_status === 'archived') {
    return { deliverable: false, reason: 'مؤرشف' };
  }
  if (!campaign.is_active || campaign.is_paused_manual) {
    return { deliverable: false, reason: 'متوقف' };
  }
  if (sub.subscription_status === 'paused' || sub.subscription_status === 'expired') {
    return { deliverable: false, reason: 'الاشتراك متوقف أو منتهٍ' };
  }

  const nowMs = now.getTime();
  const startMs = new Date(sub.starts_at).getTime();
  const endMs = new Date(sub.ends_at).getTime();
  if (!Number.isNaN(startMs) && nowMs < startMs) {
    return { deliverable: false, reason: 'لم يبدأ بعد' };
  }
  if (!Number.isNaN(endMs) && nowMs > endMs) {
    return { deliverable: false, reason: 'انتهت مدة الاشتراك' };
  }

  if (sub.schedule_mode === 'specific_days') {
    const dayIdx = now.getDay(); // 0..6
    const allowedDays = Array.isArray(sub.active_days) ? sub.active_days : [];
    if (!allowedDays.includes(dayIdx)) {
      return { deliverable: false, reason: 'خارج أيام العرض المحددة' };
    }
  }

  if (sub.time_window_enabled) {
    const startMin = parseMinutes(sub.start_time_str);
    const endMin = parseMinutes(sub.end_time_str);
    if (startMin !== null && endMin !== null) {
      const currentMin = now.getHours() * 60 + now.getMinutes();
      const withinWindow =
        startMin <= endMin
          ? currentMin >= startMin && currentMin <= endMin
          : currentMin >= startMin || currentMin <= endMin;
      if (!withinWindow) {
        return { deliverable: false, reason: 'خارج ساعات العرض اليومية' };
      }
    }
  }

  return { deliverable: true, reason: 'نشط الآن' };
}

export function normalizePhoneForWa(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('01') && digits.length === 11) {
    return `20${digits.slice(1)}`;
  }
  return digits;
}

export function buildCustomerWhatsappUrl(
  campaign: AdCampaignRow,
  merchant?: AdMerchantSubRow,
): string | null {
  const target = (
    campaign.contact_whatsapp ||
    merchant?.whatsapp_phone ||
    campaign.contact_phone ||
    merchant?.phone ||
    ''
  ).trim();
  const waNumber = normalizePhoneForWa(target);
  if (!waNumber) return null;

  const prefix =
    campaign.whatsapp_preset_prefix?.trim() ||
    'مرحباً، أستفسر بخصوص إعلان شاهدته عبر موقع وصلني ناو:';
  const storePart = merchant?.store_name ? ` (${merchant.store_name})` : '';
  const message = `${prefix} "${campaign.title}"${storePart}.`;
  return `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
}

export function buildMerchantRenewalMessage(sub: AdMerchantSubRow): string {
  const remaining = Math.max(
    0,
    Number(sub.total_amount || 0) - Number(sub.paid_amount || 0),
  );
  const dueLine =
    remaining > 0 ? `\n• المبلغ المتبقي على الاشتراك: ${remaining} ج.` : '';
  return (
    `أهلاً أستاذ ${sub.merchant_name}، معاك إدارة وصلني ناو.\n` +
    `بنفكرك بخصوص إعلان (${sub.store_name}) وموعد التجديد/المتابعة.${dueLine}\n` +
    `تحب نجدد بنفس العرض ولا نغير الصور والمنتج؟`
  );
}
