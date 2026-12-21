'use client';
import Image from 'next/image';

import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  X,
  UploadCloud,
  Trash2,
  Eye,
  BellRing,
  Zap,
  MapPin,
  Globe,
  Phone,
  MessageCircle,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import type {
  AdCampaignRow,
  AdDurationType,
  AdLocationType,
  AdMerchantSubRow,
  AdPlacementKey,
  AdPlanTier,
  AdScheduleMode,
  CloudinaryAdImage,
} from '@/lib/wasalny-ads/typesAndEngine';
import {
  AD_PLACEMENT_LABELS,
  AD_PLAN_CONFIG,
  buildCustomerWhatsappUrl,
  getDurationDaysByType,
} from '@/lib/wasalny-ads/typesAndEngine';
import type { AdCombinedRecord } from './AdsTableController';

export interface AdEditorSubmitPayload {
  subId?: string;
  campaignId?: string;
  merchantName: string;
  storeName: string;
  phone: string;
  whatsappPhone: string;
  locationType: AdLocationType;
  addressDetails: string;
  planTier: AdPlanTier;
  durationType: AdDurationType;
  durationDays: number;
  scheduleMode: AdScheduleMode;
  activeDays: number[];
  timeWindowEnabled: boolean;
  startTimeStr: string;
  endTimeStr: string;
  displayOrder?: number;
  startsAtIso: string;
  endsAtIso: string;
  totalAmount: number;
  initialPaidAmount: number; // تُستخدم عند إنشاء اشتراك جديد
  paymentDueDate: string;
  reminderEnabled: boolean;
  reminderAtIso: string | null;
  reminderNote: string;
  adminNotes: string;
  // بيانات الإعلان
  title: string;
  promoBadge: string;
  hookBody: string;
  contactPhone: string;
  contactWhatsapp: string;
  whatsappPresetPrefix: string;
  placements: AdPlacementKey[];
  slideDurationSec: number;
  allowComments: boolean;
  allowReactions: boolean;
  images: CloudinaryAdImage[];
  removedPublicIds: string[];
  isPausedManual: boolean;
  isArchived: boolean;
}

interface AdEditorModalProps {
  isOpen: boolean;
  editingRecord: AdCombinedRecord | null;
  onClose: () => void;
  onSubmit: (payload: AdEditorSubmitPayload) => Promise<void>;
}

const WEEK_DAYS = [
  { id: 6, label: 'السبت' },
  { id: 0, label: 'الأحد' },
  { id: 1, label: 'الإثنين' },
  { id: 2, label: 'الثلاثاء' },
  { id: 3, label: 'الأربعاء' },
  { id: 4, label: 'الخميس' },
  { id: 5, label: 'الجمعة' },
];

const ALL_PLACEMENTS: AdPlacementKey[] = [
  'home',
  'profile',
  'searching_driver',
  'searching_orders',
  'trip_completed',
  'ad_details',
];

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

export default function AdEditorModal({
  isOpen,
  editingRecord,
  onClose,
  onSubmit,
}: AdEditorModalProps) {
  const [merchantName, setMerchantName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [locationType, setLocationType] =
    useState<AdLocationType>('village_address');
  const [addressDetails, setAddressDetails] = useState('');
  // ========
  // ========

  const [displayOrder, setDisplayOrder] = useState<number>(
    editingRecord?.campaign?.display_order ?? 100,
  );
  // ========
  // ========
  // ========
  const touchStartXRef = useRef<number | null>(null); // ✅ في القمة دايمًا
  const [planTier, setPlanTier] = useState<AdPlanTier>('vip');
  const [durationType, setDurationType] = useState<AdDurationType>('monthly');
  const [durationDays, setDurationDays] = useState<number>(30);
  const [scheduleMode, setScheduleMode] = useState<AdScheduleMode>('all_days');
  const [activeDays, setActiveDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [timeWindowEnabled, setTimeWindowEnabled] = useState(false);
  const [startTimeStr, setStartTimeStr] = useState('16:00');
  const [endTimeStr, setEndTimeStr] = useState('23:00');

  const [startsAtLocal, setStartsAtLocal] = useState('');
  const [endsAtLocal, setEndsAtLocal] = useState('');

  const [totalAmount, setTotalAmount] = useState<string>('300');
  const [initialPaidAmount, setInitialPaidAmount] = useState<string>('300');
  const [paymentDueDate, setPaymentDueDate] = useState<string>('');

  const [reminderEnabled, setReminderEnabled] = useState<boolean>(true);
  const [reminderAtLocal, setReminderAtLocal] = useState<string>('');
  const [reminderNote, setReminderNote] = useState<string>('');
  const [adminNotes, setAdminNotes] = useState<string>('');

  // بيانات الإعلان
  const [title, setTitle] = useState('');
  const [promoBadge, setPromoBadge] = useState('');
  const [hookBody, setHookBody] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactWhatsapp, setContactWhatsapp] = useState('');
  const [whatsappPresetPrefix, setWhatsappPresetPrefix] = useState(
    'مرحباً، أستفسر بخصوص إعلان شاهدته عبر موقع وصلني ناو:',
  );

  const [placements, setPlacements] = useState<AdPlacementKey[]>([
    'home',
    'profile',
    'searching_driver',
    'searching_orders',
    'trip_completed',
    'ad_details',
  ]);

  const [slideDurationSec, setSlideDurationSec] = useState<number>(7);
  const [allowComments, setAllowComments] = useState<boolean>(true);
  const [allowReactions, setAllowReactions] = useState<boolean>(true);
  const [isPausedManual, setIsPausedManual] = useState<boolean>(false);
  const [isArchived, setIsArchived] = useState<boolean>(false);

  // الصور
  const [images, setImages] = useState<CloudinaryAdImage[]>([]);
  const [removedPublicIds, setRemovedPublicIds] = useState<string[]>([]);
  const [uploadingImage, setUploadingImage] = useState<boolean>(false);
  const [previewImgIdx, setPreviewImgIdx] = useState<number>(0);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // =========
  // =========
  // =========
  // =========

  // =========
  // =========
  // =========
  // =========

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setRemovedPublicIds([]);
    setPreviewImgIdx(0);

    if (editingRecord) {
      const { sub, campaign } = editingRecord;
      setMerchantName(sub.merchant_name || '');
      setStoreName(sub.store_name || '');
      setPhone(sub.phone || '');
      setWhatsappPhone(sub.whatsapp_phone || '');
      setLocationType(sub.location_type || 'village_address');
      setAddressDetails(sub.address_details || '');
      setPlanTier(sub.plan_tier || 'standard');
      setDurationType(sub.duration_type || 'monthly');
      setDurationDays(sub.duration_days || 30);
      setScheduleMode(sub.schedule_mode || 'all_days');
      setActiveDays(
        Array.isArray(sub.active_days)
          ? sub.active_days
          : [0, 1, 2, 3, 4, 5, 6],
      );
      setTimeWindowEnabled(Boolean(sub.time_window_enabled));
      setStartTimeStr(sub.start_time_str || '16:00');
      setEndTimeStr(sub.end_time_str || '23:00');
      setStartsAtLocal(toDatetimeLocalValue(sub.starts_at));
      setEndsAtLocal(toDatetimeLocalValue(sub.ends_at));
      setTotalAmount(String(sub.total_amount ?? 0));
      setInitialPaidAmount(String(sub.paid_amount ?? 0));
      setPaymentDueDate(sub.payment_due_date || '');
      setReminderEnabled(Boolean(sub.reminder_enabled));
      setReminderAtLocal(toDatetimeLocalValue(sub.reminder_at));
      setReminderNote(sub.reminder_note || '');
      setAdminNotes(sub.admin_notes || '');

      if (campaign) {
        setDisplayOrder(campaign.display_order ?? 100);
        setTitle(campaign.title || '');
        setPromoBadge(campaign.promo_badge || '');
        setHookBody(campaign.hook_body || '');
        setContactPhone(campaign.contact_phone || sub.phone || '');
        setContactWhatsapp(
          campaign.contact_whatsapp || sub.whatsapp_phone || '',
        );
        setWhatsappPresetPrefix(
          campaign.whatsapp_preset_prefix ||
            'مرحباً، أستفسر بخصوص إعلان شاهدته عبر موقع وصلني ناو:',
        );
        setPlacements(
          Array.isArray(campaign.placements) && campaign.placements.length > 0
            ? campaign.placements
            : ['home'],
        );
        setSlideDurationSec(campaign.slide_duration_sec || 7);
        setAllowComments(campaign.allow_comments !== false);
        setAllowReactions(campaign.allow_reactions !== false);
        setImages(Array.isArray(campaign.images) ? campaign.images : []);
        setIsPausedManual(Boolean(campaign.is_paused_manual));
        setIsArchived(Boolean(campaign.is_archived));
      }
    } else {
      const now = new Date();
      const days = 30;
      const end = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
      const reminder = new Date(end.getTime() - 24 * 60 * 60 * 1000);
      setDisplayOrder(100);
      setMerchantName('');
      setStoreName('');
      setPhone('');
      setWhatsappPhone('');
      setLocationType('village_address');
      setAddressDetails('');
      setPlanTier('vip');
      setDurationType('monthly');
      setDurationDays(days);
      setScheduleMode('all_days');
      setActiveDays([0, 1, 2, 3, 4, 5, 6]);
      setTimeWindowEnabled(false);
      setStartTimeStr('16:00');
      setEndTimeStr('23:00');
      setStartsAtLocal(toDatetimeLocalValue(now.toISOString()));
      setEndsAtLocal(toDatetimeLocalValue(end.toISOString()));
      setTotalAmount('500');
      setInitialPaidAmount('500');
      setPaymentDueDate('');
      setReminderEnabled(true);
      setReminderAtLocal(toDatetimeLocalValue(reminder.toISOString()));
      setReminderNote('متابعة التجديد قبل نهاية المدة بيوم');
      setAdminNotes('');

      setTitle('');
      setPromoBadge('عرض متاح الآن');
      setHookBody('');
      setContactPhone('');
      setContactWhatsapp('');
      setWhatsappPresetPrefix(
        'مرحباً، أستفسر بخصوص إعلان شاهدته عبر موقع وصلني ناو:',
      );
      setPlacements([
        'home',
        'profile',
        'searching_driver',
        'searching_orders',
        'trip_completed',
        'ad_details',
      ]);
      setSlideDurationSec(AD_PLAN_CONFIG.vip.defaultDurationSec);
      setAllowComments(true);
      setAllowReactions(true);
      setImages([]);
      setIsPausedManual(false);
      setIsArchived(false);
    }
  }, [isOpen, editingRecord]);
  // =========
  // =========
  // =========
  // =========
  // =========
  // =========
  // =========
  // =========
  if (!isOpen) return null;

  const planCfg = AD_PLAN_CONFIG[planTier] || AD_PLAN_CONFIG.standard;

  const handlePlanChange = (nextPlan: AdPlanTier) => {
    setPlanTier(nextPlan);
    const cfg = AD_PLAN_CONFIG[nextPlan];
    setSlideDurationSec(cfg.defaultDurationSec);
    if (cfg.allPlacements) {
      setPlacements([...ALL_PLACEMENTS]);
    } else if (placements.length > 2) {
      setPlacements(['home', 'ad_details']);
    }
  };

  const handleDurationTypeChange = (nextType: AdDurationType) => {
    setDurationType(nextType);
    const days = getDurationDaysByType(nextType, durationDays);
    setDurationDays(days);

    const startDate = startsAtLocal ? new Date(startsAtLocal) : new Date();
    if (!Number.isNaN(startDate.getTime())) {
      const nextEnd = new Date(
        startDate.getTime() + days * 24 * 60 * 60 * 1000,
      );
      setEndsAtLocal(toDatetimeLocalValue(nextEnd.toISOString()));
      const nextRem = new Date(nextEnd.getTime() - 24 * 60 * 60 * 1000);
      if (!reminderAtLocal) {
        setReminderAtLocal(toDatetimeLocalValue(nextRem.toISOString()));
      }
    }
  };

  const toggleDay = (dayId: number) => {
    setActiveDays((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId],
    );
  };

  const togglePlacement = (p: AdPlacementKey) => {
    setPlacements((prev) => {
      if (prev.includes(p)) {
        return prev.length > 1 ? prev.filter((item) => item !== p) : prev;
      }
      return [...prev, p];
    });
  };
  // ==========
  // ==========
  // ==========
  // ==========

  // =============
  // =============
  // =============
  // =============
  // =============
  // =============
  // =============
  const handleFormSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (
      !merchantName.trim() ||
      !storeName.trim() ||
      !phone.trim() ||
      !title.trim() ||
      !hookBody.trim()
    ) {
      setErrorMsg(
        'يرجى استكمال اسم التاجر، اسم المحل، الهاتف، عنوان الإعلان، ونص الجذب.',
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const startIso = startsAtLocal
        ? new Date(startsAtLocal).toISOString()
        : new Date().toISOString();
      const endIso = endsAtLocal
        ? new Date(endsAtLocal).toISOString()
        : new Date(
            Date.now() + durationDays * 24 * 60 * 60 * 1000,
          ).toISOString();

      await onSubmit({
        subId: editingRecord?.sub.id,
        displayOrder: Number(displayOrder) || 100,
        campaignId: editingRecord?.campaign?.id,
        merchantName: merchantName.trim(),
        storeName: storeName.trim(),
        phone: phone.trim(),
        whatsappPhone: whatsappPhone.trim(),
        locationType,
        addressDetails: addressDetails.trim(),
        planTier,
        durationType,
        durationDays: Math.max(1, Number(durationDays) || 7),
        scheduleMode,
        activeDays:
          scheduleMode === 'all_days' ? [0, 1, 2, 3, 4, 5, 6] : activeDays,
        timeWindowEnabled,
        startTimeStr,
        endTimeStr,
        startsAtIso: startIso,
        endsAtIso: endIso,
        totalAmount: Math.max(0, Number(totalAmount) || 0),
        initialPaidAmount: Math.max(0, Number(initialPaidAmount) || 0),
        paymentDueDate: paymentDueDate || '',
        reminderEnabled,
        reminderAtIso:
          reminderEnabled && reminderAtLocal
            ? new Date(reminderAtLocal).toISOString()
            : null,
        reminderNote: reminderNote.trim(),
        adminNotes: adminNotes.trim(),
        title: title.trim(),
        promoBadge: promoBadge.trim(),
        hookBody: hookBody.trim(),
        contactPhone: (contactPhone || phone).trim(),
        contactWhatsapp: (contactWhatsapp || whatsappPhone || phone).trim(),
        whatsappPresetPrefix:
          whatsappPresetPrefix.trim() ||
          'مرحباً، أستفسر بخصوص إعلان شاهدته عبر موقع وصلني ناو:',
        placements,
        slideDurationSec: Math.min(
          60,
          Math.max(3, Number(slideDurationSec) || 7),
        ),
        allowComments,
        allowReactions,
        images,
        removedPublicIds,
        isPausedManual,
        isArchived,
      });
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'حدث خطأ أثناء الحفظ');
    } finally {
      setSubmitting(false);
    }
  };
  // =================
  // =================
  // =================
  // =================

  // =================
  // =================
  // =================
  // =================
  // =================
  // معاينة مباشرة لشكل المكون
  const previewCampaignObj: AdCampaignRow = {
    id: editingRecord?.campaign?.id || 'preview',
    subscription_id: editingRecord?.sub.id || 'preview',
    title: title || 'عنوان العرض أو المنتج',
    promo_badge: promoBadge || null,
    hook_body: hookBody || 'وصف جذاب يوضح المنتج أو العرض للعميل في القرية...',
    contact_phone: contactPhone || phone || '01000000000',
    contact_whatsapp: contactWhatsapp || whatsappPhone || phone || null,
    whatsapp_preset_prefix: whatsappPresetPrefix,
    placements,
    display_order: Number(displayOrder) || 100,
    priority_weight: planCfg.defaultPriority,
    slide_duration_sec: slideDurationSec,
    allow_comments: allowComments,
    allow_reactions: allowReactions,
    images,
    is_active: true,
    is_paused_manual: isPausedManual,
    is_archived: isArchived,
    views_count: editingRecord?.campaign?.views_count || 0,
    contact_clicks_count: editingRecord?.campaign?.contact_clicks_count || 0,
    likes_count: editingRecord?.campaign?.likes_count || 0,
    comments_count: editingRecord?.campaign?.comments_count || 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const previewSubObj: AdMerchantSubRow = {
    ...(editingRecord?.sub || {
      id: 'preview',
      village_id: null,
      phone: phone || '01000000000',
      whatsapp_phone: whatsappPhone || null,
      plan_tier: planTier,
      duration_type: durationType,
      duration_days: durationDays,
      schedule_mode: scheduleMode,
      active_days: activeDays,
      time_window_enabled: timeWindowEnabled,
      start_time_str: startTimeStr,
      end_time_str: endTimeStr,
      starts_at: new Date().toISOString(),
      ends_at: new Date().toISOString(),
      subscription_status: 'active',
      total_amount: Number(totalAmount) || 0,
      paid_amount: Number(initialPaidAmount) || 0,
      remaining_amount: Math.max(
        0,
        (Number(totalAmount) || 0) - (Number(initialPaidAmount) || 0),
      ),
      payment_due_date: null,
      reminder_enabled: reminderEnabled,
      reminder_at: null,
      reminder_note: null,
      reminder_sent: false,
      reminder_sent_at: null,
      admin_notes: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),
    merchant_name: merchantName || 'اسم التاجر',
    store_name: storeName || 'اسم المحل / النشاط',
    location_type: locationType,
    address_details: addressDetails || null,
  };

  const previewWaUrl = buildCustomerWhatsappUrl(
    previewCampaignObj,
    previewSubObj,
  );
  const currentPreviewImg = images[previewImgIdx] || images[0] || null;
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // const touchStartXRef = useRef<number | null>(null);
  const SWIPE_THRESHOLD = 40;

  const previewImagesCount = previewCampaignObj?.images?.length ?? 0; // عدّل الاسم لو مصفوفة الصور اسمها مختلف

  const handleNextPreviewImg = () => {
    if (previewImagesCount <= 1) return;
    setPreviewImgIdx((prev) => (prev + 1) % previewImagesCount);
  };

  const handlePrevPreviewImg = () => {
    if (previewImagesCount <= 1) return;
    setPreviewImgIdx(
      (prev) => (prev - 1 + previewImagesCount) % previewImagesCount,
    );
  };
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // ==========
  const handleFileUpload = async (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0) return;
    if (images.length >= planCfg.maxImages) {
      setErrorMsg(
        `الحد الأقصى للصور في ${planCfg.labelAr} هو ${planCfg.maxImages} صور.`,
      );
      return;
    }

    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
    if (!cloudName || !uploadPreset) {
      setErrorMsg('إعدادات Cloudinary غير مكتملة.');
      return;
    }

    setErrorMsg(null);
    setUploadingImage(true);
    try {
      const remainingSlots = planCfg.maxImages - images.length;
      const filesToUpload = Array.from(filesList).slice(0, remainingSlots);

      for (const file of filesToUpload) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('upload_preset', uploadPreset);

        const res = await fetch(
          `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
          { method: 'POST', body: fd },
        );
        const data = await res.json();
        if (!res.ok || !data?.secure_url || !data?.public_id) {
          throw new Error(data?.error?.message || 'فشل رفع الصورة');
        }

        const nextImage: CloudinaryAdImage = {
          url: data.secure_url,
          public_id: data.public_id,
        };
        setImages((prev) => [...prev, nextImage]);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'خطأ أثناء رفع الصورة');
    } finally {
      setUploadingImage(false);
    }
  };
  // ==========
  // ==========
  const handleRemoveImage = (idx: number) => {
    const target = images[idx];
    if (target?.public_id) {
      setRemovedPublicIds((prev) =>
        prev.includes(target.public_id) ? prev : [...prev, target.public_id],
      );
    }
    setImages((prev) => prev.filter((_, i) => i !== idx));
    setPreviewImgIdx(0);
  };
  // =============
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================

  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // تحويل أي صورة إلى رئيسية (نقلها لـ index 0)
  const handleSetMainImage = (idx: number) => {
    if (idx <= 0 || idx >= images.length) return;
    setImages((prev) => {
      const next = [...prev];
      const [picked] = next.splice(idx, 1);
      next.unshift(picked);
      return next;
    });
    setPreviewImgIdx(0);
  };

  // تحريك صورة يمين/شمال في الترتيب
  const handleMoveImage = (idx: number, direction: 'prev' | 'next') => {
    const targetIdx = direction === 'prev' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= images.length) return;

    setImages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });

    setPreviewImgIdx((prev) => {
      if (prev === idx) return targetIdx;
      if (prev === targetIdx) return idx;
      return prev;
    });
  };
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  // =======================================
  return (
    <div className='fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center p-3 sm:p-5 overflow-y-auto'>
      <div
        dir='rtl'
        className='w-full max-w-5xl rounded-3xl bg-slate-900 border border-white/15 shadow-2xl overflow-hidden my-4'
      >
        {/* الهيدر */}
        <div className='px-5 py-4 bg-slate-950/70 border-b border-white/10 flex items-center justify-between'>
          <div className='flex items-center gap-2.5'>
            <Zap className='w-5 h-5 text-emerald-400' />
            <h2 className='text-base sm:text-lg font-black text-white'>
              {editingRecord
                ? `تعديل اشتراك وإعلان: ${editingRecord.sub.store_name}`
                : 'إضافة تاجر واشتراك وإعلان جديد'}
            </h2>
          </div>
          <button
            type='button'
            onClick={onClose}
            className='p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer'
          >
            <X className='w-4 h-4' />
          </button>
        </div>

        <form
          onSubmit={(e) => void handleFormSubmit(e)}
          className='p-5 space-y-6'
        >
          {errorMsg ? (
            <div className='rounded-xl bg-rose-500/15 border border-rose-500/30 px-4 py-2.5 text-xs font-bold text-rose-200'>
              {errorMsg}
            </div>
          ) : null}

          <div className='grid grid-cols-1 lg:grid-cols-12 gap-6'>
            {/* العمود الأيمن: الإدخال والتفاصيل (7 أعمدة) */}
            <div className='lg:col-span-7 space-y-5'>
              {/* 1. بيانات التاجر والمحل */}
              <div className='rounded-2xl bg-slate-950/50 border border-white/10 p-4 space-y-3'>
                <h3 className='text-xs sm:text-sm font-extrabold text-blue-200'>
                  1. بيانات التاجر والموقع
                </h3>
                <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
                  <input
                    type='text'
                    required
                    value={merchantName}
                    onChange={(e) => setMerchantName(e.target.value)}
                    placeholder='اسم التاجر'
                    className='px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                  />
                  <input
                    type='text'
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder='اسم المحل أو النشاط'
                    className='px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                  />
                  <input
                    type='text'
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder='رقم الهاتف الأساسي'
                    className='px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                  />
                  <input
                    type='text'
                    value={whatsappPhone}
                    onChange={(e) => setWhatsappPhone(e.target.value)}
                    placeholder='رقم واتساب (اختياري)'
                    className='px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                  />
                </div>

                <div className='grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center'>
                  <select
                    value={locationType}
                    onChange={(e) =>
                      setLocationType(e.target.value as AdLocationType)
                    }
                    className='px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs font-bold text-slate-200'
                  >
                    <option value='village_address'>عنوان في القرية</option>
                    <option value='online'>أونلاين فقط</option>
                  </select>

                  <textarea
                    rows={1}
                    value={addressDetails}
                    onChange={(e) => {
                      setAddressDetails(e.target.value);
                      e.currentTarget.style.height = 'auto';
                      e.currentTarget.style.height = `${e.currentTarget.scrollHeight}px`;
                    }}
                    placeholder={
                      locationType === 'online'
                        ? 'مثال: توصيل داخل القرى أونلاين'
                        : 'مثال: شارع المركز أمام المسجد'
                    }
                    className='sm:col-span-2 w-full min-h-[38px] max-h-32 px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white leading-relaxed resize-none overflow-y-auto focus:outline-none focus:border-emerald-500/50'
                  />
                </div>
              </div>

              {/* 2. الباقة والمدة وجدولة الأيام والساعات */}
              <div className='rounded-2xl bg-slate-950/50 border border-white/10 p-4 space-y-3'>
                <h3 className='text-xs sm:text-sm font-extrabold text-emerald-200'>
                  2. الباقة والمدة وجدولة الأيام والساعات
                </h3>

                <div className='grid grid-cols-1 sm:grid-cols-3 gap-2.5'>
                  <select
                    value={planTier}
                    onChange={(e) =>
                      handlePlanChange(e.target.value as AdPlanTier)
                    }
                    className='px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs font-bold text-white'
                  >
                    <option value='vip'>باقة مميزة (VIP)</option>
                    <option value='standard'>باقة عادية</option>
                    <option value='trial'>تجربة محدودة</option>
                  </select>

                  <select
                    value={durationType}
                    onChange={(e) =>
                      handleDurationTypeChange(e.target.value as AdDurationType)
                    }
                    className='px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs font-bold text-white'
                  >
                    <option value='weekly'>أسبوعي (7 أيام)</option>
                    <option value='biweekly'>نصف شهري (15 يوم)</option>
                    <option value='monthly'>شهري (30 يوم)</option>
                    <option value='custom'>مدة مخصصة (أيام)</option>
                  </select>

                  <input
                    type='number'
                    min='1'
                    value={durationDays}
                    onChange={(e) =>
                      setDurationDays(Number(e.target.value) || 1)
                    }
                    className='px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                    placeholder='عدد الأيام'
                  />
                </div>

                <div className='grid grid-cols-1 sm:grid-cols-2 gap-2.5'>
                  <div className='space-y-1 min-w-0'>
                    <label className='text-[10px] text-slate-300'>
                      بداية الاشتراك
                    </label>
                    <input
                      type='datetime-local'
                      value={startsAtLocal}
                      onChange={(e) => setStartsAtLocal(e.target.value)}
                      className='w-full min-w-0 px-3 py-1.5 rounded-xl bg-slate-800 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400/60 [color-scheme:dark]'
                    />
                  </div>
                  <div className='space-y-1 min-w-0'>
                    <label className='text-[10px] text-slate-300'>
                      نهاية الاشتراك
                    </label>
                    <input
                      type='datetime-local'
                      value={endsAtLocal}
                      onChange={(e) => setEndsAtLocal(e.target.value)}
                      className='w-full min-w-0 px-3 py-1.5 rounded-xl bg-slate-800 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400/60 [color-scheme:dark]'
                    />
                  </div>
                </div>

                {/* جدول الأيام (كل الأيام / الجمعة فقط / 3 أيام في الأسبوع) */}
                <div className='space-y-2 pt-1'>
                  <div className='flex items-center gap-3'>
                    <label className='inline-flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer'>
                      <input
                        type='radio'
                        checked={scheduleMode === 'all_days'}
                        onChange={() => setScheduleMode('all_days')}
                      />
                      <span>كل الأيام</span>
                    </label>
                    <label className='inline-flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer'>
                      <input
                        type='radio'
                        checked={scheduleMode === 'specific_days'}
                        onChange={() => setScheduleMode('specific_days')}
                      />
                      <span>أيام محددة (مثلاً الجمعة فقط أو 3 أيام/أسبوع)</span>
                    </label>
                  </div>

                  {scheduleMode === 'specific_days' ? (
                    <div className='flex flex-wrap gap-1.5'>
                      {WEEK_DAYS.map((d) => {
                        const active = activeDays.includes(d.id);
                        return (
                          <button
                            key={d.id}
                            type='button'
                            onClick={() => toggleDay(d.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              active
                                ? 'bg-emerald-600/25 border-emerald-400/50 text-emerald-200'
                                : 'bg-slate-900 border-white/10 text-slate-400'
                            }`}
                          >
                            {d.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                {/* نافذة ساعات داخل اليوم */}
                <div className='pt-1 space-y-2'>
                  <label className='inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer'>
                    <input
                      type='checkbox'
                      checked={timeWindowEnabled}
                      onChange={(e) => setTimeWindowEnabled(e.target.checked)}
                    />
                    <span>تحديد ساعات معينة داخل اليوم</span>
                  </label>
                  {timeWindowEnabled ? (
                    <div className='flex items-center gap-2'>
                      <input
                        type='time'
                        value={startTimeStr}
                        onChange={(e) => setStartTimeStr(e.target.value)}
                        className='px-2.5 py-1.5 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                      />
                      <span className='text-xs text-slate-400'>إلى</span>
                      <input
                        type='time'
                        value={endTimeStr}
                        onChange={(e) => setEndTimeStr(e.target.value)}
                        className='px-2.5 py-1.5 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                      />
                    </div>
                  ) : null}
                </div>
              </div>
              {/* ============= */}
              {/* ============= */}
              {/* ============= */}
              {/* ============= */}

              {/* 3. الحسابات والتذكير عبر الكرون وبوت التيلجرام الجديد */}
              <div className='rounded-2xl bg-slate-950/50 border border-white/10 p-4 space-y-3'>
                <h3 className='text-xs sm:text-sm font-extrabold text-blue-200 flex items-center gap-1.5'>
                  <BellRing className='w-4 h-4 text-blue-400' />
                  <span>3. الحسابات والتذكير (تيلجرام + كرون)</span>
                </h3>

                <div className='grid grid-cols-1 sm:grid-cols-3 gap-2.5'>
                  <div className='space-y-1'>
                    <label className='text-[10px] text-slate-400'>
                      إجمالي الاشتراك (ج)
                    </label>
                    <input
                      type='number'
                      min='0'
                      step='0.5'
                      value={totalAmount}
                      onChange={(e) => setTotalAmount(e.target.value)}
                      className='w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                    />
                  </div>

                  {!editingRecord ? (
                    <div className='space-y-1'>
                      <label className='text-[10px] text-slate-400'>
                        المدفوع الآن (ج)
                      </label>
                      <input
                        type='number'
                        min='0'
                        step='0.5'
                        value={initialPaidAmount}
                        onChange={(e) => setInitialPaidAmount(e.target.value)}
                        className='w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                      />
                    </div>
                  ) : (
                    <div className='space-y-1'>
                      <label className='text-[10px] text-slate-400'>
                        المدفوع المسجل
                      </label>
                      <div className='px-3 py-1.5 rounded-xl bg-slate-900/60 border border-white/5 text-xs font-bold text-emerald-300'>
                        {editingRecord.sub.paid_amount} ج
                      </div>
                    </div>
                  )}

                  <div className='space-y-1'>
                    <label className='text-[10px] text-slate-300'>
                      موعد سداد المتبقي
                    </label>
                    <input
                      type='date'
                      value={paymentDueDate}
                      onChange={(e) => setPaymentDueDate(e.target.value)}
                      className='w-full px-3 py-1.5 rounded-xl bg-slate-800 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400/60 [color-scheme:dark]'
                    />
                  </div>
                </div>

                <div className='pt-1 space-y-2 border-t border-white/[0.06]'>
                  <label className='inline-flex items-center gap-2 text-xs font-bold text-white cursor-pointer'>
                    <input
                      type='checkbox'
                      checked={reminderEnabled}
                      onChange={(e) => setReminderEnabled(e.target.checked)}
                    />
                    <span>
                      تفعيل تذكير التاجر/التجديد على بوت التيلجرام الجديد
                    </span>
                  </label>

                  {reminderEnabled ? (
                    <div className='grid grid-cols-1 sm:grid-cols-2 gap-2.5'>
                      <input
                        type='datetime-local'
                        value={reminderAtLocal}
                        onChange={(e) => setReminderAtLocal(e.target.value)}
                        className='w-full min-w-0 px-3 py-1.5 rounded-xl bg-slate-800 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400/60 [color-scheme:dark]'
                      />
                      <input
                        type='text'
                        value={reminderNote}
                        onChange={(e) => setReminderNote(e.target.value)}
                        placeholder='ملاحظة التذكير...'
                        className='w-full min-w-0 px-3 py-1.5 rounded-xl bg-slate-800 border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-400/60'
                      />
                    </div>
                  ) : null}
                </div>
              </div>
              {/* ============= */}
              {/* ============= */}
              {/* ============= */}
              {/* ============= */}
              {/* ============= */}
              {/* ============= */}
              {/* 4. محتوى الإعلان والصفحات والصور */}
              <div className='rounded-2xl bg-slate-950/50 border border-white/10 p-4 space-y-3'>
                <h3 className='text-xs sm:text-sm font-extrabold text-emerald-200'>
                  4. محتوى الإعلان والصفحات والصور (حد أقصى {planCfg.maxImages}{' '}
                  صور)
                </h3>

                <div className='grid grid-cols-1 sm:grid-cols-2 gap-2.5'>
                  <input
                    type='text'
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder='عنوان الإعلان / المنتج'
                    className='px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                  />
                  <input
                    type='text'
                    value={promoBadge}
                    onChange={(e) => setPromoBadge(e.target.value)}
                    placeholder='شارة عرض (مثلاً: عرض الجمعة / خصم)'
                    className='px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                  />
                </div>

                <textarea
                  rows={2}
                  required
                  value={hookBody}
                  onChange={(e) => setHookBody(e.target.value)}
                  placeholder='وصف المنتج أو نص الجذب للعميل...'
                  className='w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                />

                <div className='grid grid-cols-1 sm:grid-cols-2 gap-2.5'>
                  <input
                    type='text'
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder='رقم اتصال الإعلان (لو مختلف)'
                    className='px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                  />
                  <div className='space-y-1.5'>
                    <div className='flex items-center justify-between text-[11px]'>
                      <label
                        htmlFor='slide-duration-sec'
                        className='font-bold text-slate-300'
                      >
                        ثواني الظهور
                      </label>
                      <span className='px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-extrabold'>
                        {slideDurationSec} ث
                      </span>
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

                    <input
                      id='slide-duration-sec'
                      type='number'
                      min={3}
                      max={60}
                      value={slideDurationSec}
                      onChange={(e) =>
                        setSlideDurationSec(Number(e.target.value) || 7)
                      }
                      placeholder='ثواني الظهور'
                      className='w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white focus:outline-none focus:border-emerald-400/60 transition-colors'
                    />
                  </div>
                </div>

                <input
                  type='text'
                  value={whatsappPresetPrefix}
                  onChange={(e) => setWhatsappPresetPrefix(e.target.value)}
                  placeholder='مقدمة رسالة الواتساب الجاهزة...'
                  className='w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white'
                />
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}

                {/* ترتيب ظهور الإعلان */}
                <div className='space-y-1.5 pt-1'>
                  <label
                    htmlFor='display-order-input'
                    className='text-[11px] font-bold text-slate-300 block'
                  >
                    ترتيب ظهور الإعلان (الرقم الأصغر يظهر أولًا — الافتراضي
                    100):
                  </label>
                  <input
                    id='display-order-input'
                    type='number'
                    min={1}
                    value={displayOrder}
                    onChange={(e) =>
                      setDisplayOrder(
                        Math.max(1, Number(e.target.value) || 100),
                      )
                    }
                    className='w-full sm:w-52 px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs text-white tabular-nums focus:outline-none focus:border-emerald-500/50'
                  />
                </div>
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}

                {/* الصفحات المختارة */}
                <div className='space-y-1.5'>
                  <span className='text-[11px] font-bold text-slate-300 block'>
                    صفحات ظهور الإعلان:
                  </span>
                  <div className='flex flex-wrap gap-1.5'>
                    {ALL_PLACEMENTS.map((p) => {
                      const active = placements.includes(p);
                      return (
                        <button
                          key={p}
                          type='button'
                          onClick={() => togglePlacement(p)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            active
                              ? 'bg-blue-600/25 border-blue-400/50 text-blue-200'
                              : 'bg-slate-900 border-white/10 text-slate-400'
                          }`}
                        >
                          {AD_PLACEMENT_LABELS[p]}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
                {/* ========== */}
                {/* خيارات الكومنتات والتفاعل والإيقاف/الأرشفة */}
                <div className='flex flex-wrap gap-4 pt-1 text-xs text-slate-200'>
                  <label className='inline-flex items-center gap-1.5 cursor-pointer'>
                    <input
                      type='checkbox'
                      checked={allowReactions}
                      onChange={(e) => setAllowReactions(e.target.checked)}
                    />
                    <span>تفعيل الإعجاب</span>
                  </label>
                  <label className='inline-flex items-center gap-1.5 cursor-pointer'>
                    <input
                      type='checkbox'
                      checked={allowComments}
                      onChange={(e) => setAllowComments(e.target.checked)}
                    />
                    <span>تفعيل الكومنتات</span>
                  </label>
                  <label className='inline-flex items-center gap-1.5 cursor-pointer'>
                    <input
                      type='checkbox'
                      checked={isPausedManual}
                      onChange={(e) => setIsPausedManual(e.target.checked)}
                    />
                    <span>إيقاف مؤقت</span>
                  </label>
                  <label className='inline-flex items-center gap-1.5 cursor-pointer'>
                    <input
                      type='checkbox'
                      checked={isArchived}
                      onChange={(e) => setIsArchived(e.target.checked)}
                    />
                    <span>نقل للأرشيف</span>
                  </label>
                </div>
                {/* ===================== */}
                {/* ===================== */}
                {/* ===================== */}
                {/* ===================== */}
                {/* ===================== */}
                {/* ===================== */}
                {/* ===================== */}

                {/* رفع وحذف الصور عبر Cloudinary */}
                <div className='space-y-2.5 pt-2 border-t border-white/[0.06]'>
                  <div className='flex items-center justify-between gap-2'>
                    <label
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
                        uploadingImage || images.length >= planCfg.maxImages
                          ? 'bg-slate-800/60 border-white/10 text-slate-500 cursor-not-allowed opacity-70'
                          : 'bg-emerald-600/20 hover:bg-emerald-600/30 border-emerald-500/35 text-emerald-200 cursor-pointer'
                      }`}
                    >
                      <UploadCloud className='w-4 h-4 shrink-0' />
                      <span>
                        {uploadingImage
                          ? 'جاري الرفع والضغط...'
                          : images.length >= planCfg.maxImages
                            ? 'اكتمل الحد الأقصى'
                            : 'رفع صور للمنتج'}
                      </span>
                      <input
                        type='file'
                        accept='image/jpeg,image/png,image/webp'
                        multiple
                        disabled={
                          uploadingImage || images.length >= planCfg.maxImages
                        }
                        onChange={(e) => {
                          const files = e.target.files;
                          void handleFileUpload(files);
                          e.target.value = '';
                        }}
                        className='hidden'
                      />
                    </label>
                    <span className='text-[11px] text-slate-400 tabular-nums'>
                      {images.length} / {planCfg.maxImages} صور
                    </span>
                  </div>

                  {images.length > 0 ? (
                    <div className='flex flex-wrap gap-3'>
                      {images.map((img, i) => {
                        const isMain = i === 0;
                        const isActive = previewImgIdx === i;
                        return (
                          <div
                            key={img.public_id || i}
                            className='flex flex-col items-center gap-1'
                          >
                            <div
                              className={`relative w-20 h-20 rounded-xl overflow-hidden bg-slate-900 group transition ${
                                isActive
                                  ? 'border-2 border-emerald-400 ring-2 ring-emerald-500/25'
                                  : 'border border-white/15 hover:border-white/30'
                              }`}
                            >
                              <img
                                src={img.url}
                                alt={`صورة ${i + 1}`}
                                className='w-full h-full object-cover cursor-pointer'
                                onClick={() => setPreviewImgIdx(i)}
                              />

                              {/* رقم الصورة */}
                              <span className='pointer-events-none absolute top-1 right-1 px-1 py-0.5 rounded bg-slate-950/80 text-[9px] font-bold text-slate-200 tabular-nums'>
                                #{i + 1}
                              </span>

                              {/* زر الحذف */}
                              <button
                                type='button'
                                onClick={() => handleRemoveImage(i)}
                                title='إزالة الصورة (سيتم حذفها من Cloudinary عند الحفظ)'
                                className='absolute top-1 left-1 p-1 rounded-lg bg-rose-600/90 text-white hover:bg-rose-500 opacity-90 group-hover:opacity-100 transition cursor-pointer'
                              >
                                <Trash2 className='w-3 h-3' />
                              </button>

                              {/* بادج الرئيسية أو زر تحويلها لرئيسية */}
                              {isMain ? (
                                <span className='pointer-events-none absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-emerald-600/95 text-[9px] font-extrabold text-white shadow'>
                                  رئيسية
                                </span>
                              ) : (
                                <button
                                  type='button'
                                  onClick={() => handleSetMainImage(i)}
                                  title='تعيين كصورة رئيسية'
                                  className='opacity-95 group-hover:opacity-100 absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-slate-950/85 hover:bg-emerald-600 text-[9px] font-bold text-slate-200 hover:text-white border border-white/15 transition cursor-pointer'
                                >
                                  رئيسية؟
                                </button>
                              )}
                            </div>

                            {/* أزرار ترتيب الصورة */}
                            {images.length > 1 ? (
                              <div className='flex items-center gap-1'>
                                <button
                                  type='button'
                                  disabled={i === 0}
                                  onClick={() => handleMoveImage(i, 'prev')}
                                  title='تحريك للخلف (أقرب للبداية)'
                                  className='p-1 rounded-md bg-slate-800/90 hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed border border-white/10 text-slate-200 cursor-pointer'
                                >
                                  <ChevronRight className='w-3 h-3' />
                                </button>
                                <button
                                  type='button'
                                  disabled={i === images.length - 1}
                                  onClick={() => handleMoveImage(i, 'next')}
                                  title='تحريك للأمام (أبعد عن البداية)'
                                  className='p-1 rounded-md bg-slate-800/90 hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed border border-white/10 text-slate-200 cursor-pointer'
                                >
                                  <ChevronLeft className='w-3 h-3' />
                                </button>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className='text-[11px] text-slate-500'>
                      الصيغ المدعومة: JPG, PNG, WebP. أول صورة تكون الرئيسية.
                    </p>
                  )}
                </div>
              </div>
              {/* ===================== */}
              {/* ===================== */}
              {/* ===================== */}
              {/* ===================== */}
              {/* ===================== */}
              {/* ===================== */}
              {/* ===================== */}
              {/* ===================== */}
              {/* ===================== */}
              {/* ===================== */}
              {/* ===================== */}
              {/* ===================== */}
            </div>
            {/* ================================ */}
            {/* ================================ */}
            {/* ================================ */}
            {/* ================================ */}
            {/* ================================ */}
            {/* ================================ */}
            {/* ================================ */}
            {/* ================================ */}
            {/* ================================ */}
            {/* ================================ */}

            {/* العمود الأيسر: المعاينة المباشرة قبل الحفظ (5 أعمدة) */}
            <div className='lg:col-span-5 space-y-2.5 min-w-0'>
              <div className='rounded-2xl bg-slate-950/65 border border-white/10 p-3 sm:p-3.5 space-y-2.5 lg:sticky lg:top-3 min-w-0'>
                <div className='flex items-center justify-between gap-2 min-w-0'>
                  <span className='text-[11px] sm:text-xs font-extrabold text-blue-200 inline-flex items-center gap-1.5 min-w-0'>
                    <Eye className='w-3.5 h-3.5 text-blue-400 shrink-0' />
                    <span className='truncate'>معاينة مباشرة لشكل الإعلان</span>
                  </span>
                  <span className='text-[9px] sm:text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] text-slate-300 shrink-0 whitespace-nowrap'>
                    {planCfg.labelAr}
                  </span>
                </div>

                {/* بطاقة المعاينة */}

                <div className='rounded-xl bg-slate-900/90 border border-white/10 overflow-hidden shadow-md min-w-0'>
                  <div
                    onTouchStart={(e) => {
                      touchStartXRef.current = e.touches[0]?.clientX ?? null;
                    }}
                    onTouchEnd={(e) => {
                      const startX = touchStartXRef.current;
                      touchStartXRef.current = null;
                      if (startX === null) return;

                      const endX = e.changedTouches[0]?.clientX ?? startX;
                      const deltaX = endX - startX;

                      if (Math.abs(deltaX) < SWIPE_THRESHOLD) return;

                      if (deltaX < 0) {
                        handleNextPreviewImg();
                      } else {
                        handlePrevPreviewImg();
                      }
                    }}
                    className='relative h-36 sm:h-44 bg-slate-950/90 flex items-center justify-center overflow-hidden p-2 touch-pan-y select-none'
                  >
                    {currentPreviewImg ? (
                      <Image
                        key={`${currentPreviewImg.url}-${previewImgIdx}`}
                        src={currentPreviewImg.url}
                        alt={previewCampaignObj.title}
                        fill
                        sizes='(max-width: 640px) 100vw, (max-width: 1024px) 100vw, 420px'
                        className='object-contain p-2 transition-opacity duration-300'
                      />
                    ) : (
                      <span className='text-[11px] text-slate-500 text-center px-2 break-words'>
                        معاينة صورة المنتج (تظهر واضحة بعد الرفع)
                      </span>
                    )}

                    {promoBadge ? (
                      <span className='pointer-events-none absolute top-2 right-2 z-10 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] sm:text-[10px] font-extrabold shadow max-w-[75%] truncate'>
                        {promoBadge}
                      </span>
                    ) : null}

                    {images.length > 1 ? (
                      <>
                        {/* سهم السابق (يمين في RTL) */}
                        <button
                          type='button'
                          onClick={() =>
                            setPreviewImgIdx((prev) =>
                              prev <= 0 ? images.length - 1 : prev - 1,
                            )
                          }
                          aria-label='الصورة السابقة'
                          title='الصورة السابقة'
                          className='absolute right-1.5 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-slate-950/75 hover:bg-slate-900 border border-white/15 text-white flex items-center justify-center shadow transition cursor-pointer'
                        >
                          <ChevronRight className='w-4 h-4' />
                        </button>

                        {/* سهم التالي (شمال في RTL) */}
                        <button
                          type='button'
                          onClick={() =>
                            setPreviewImgIdx((prev) =>
                              prev >= images.length - 1 ? 0 : prev + 1,
                            )
                          }
                          aria-label='الصورة التالية'
                          title='الصورة التالية'
                          className='absolute left-1.5 top-1/2 -translate-y-1/2 z-10 w-7 h-7 rounded-full bg-slate-950/75 hover:bg-slate-900 border border-white/15 text-white flex items-center justify-center shadow transition cursor-pointer'
                        >
                          <ChevronLeft className='w-4 h-4' />
                        </button>

                        {/* عداد صغير + نقاط التنقل */}
                        <span className='pointer-events-none absolute top-2 left-2 z-10 px-1.5 py-0.5 rounded-full bg-black/55 text-[9px] font-bold text-slate-200 tabular-nums'>
                          {previewImgIdx + 1} / {images.length}
                        </span>

                        <div className='absolute bottom-1.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/45'>
                          {images.map((_, i) => (
                            <button
                              key={i}
                              type='button'
                              onClick={() => setPreviewImgIdx(i)}
                              aria-label={`صورة ${i + 1}`}
                              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                i === previewImgIdx
                                  ? 'w-3.5 bg-white'
                                  : 'w-1.5 bg-white/45 hover:bg-white/75'
                              }`}
                            />
                          ))}
                        </div>
                      </>
                    ) : null}
                  </div>

                  <div className='p-2.5 sm:p-3 space-y-1.5 min-w-0'>
                    <div className='flex items-start justify-between gap-2 min-w-0'>
                      <h4 className='text-xs sm:text-[13px] font-black text-white leading-snug break-words min-w-0'>
                        {previewCampaignObj.title}
                      </h4>
                      <span className='text-[10px] font-bold text-emerald-300 shrink-0 whitespace-nowrap'>
                        {previewSubObj.store_name}
                      </span>
                    </div>

                    <p className='text-[11px] text-slate-300 leading-relaxed break-words whitespace-pre-line'>
                      {previewCampaignObj.hook_body}
                    </p>

                    <div className='text-[10px] text-slate-400 flex items-start gap-1 leading-snug min-w-0'>
                      {locationType === 'online' ? (
                        <>
                          <Globe className='w-3 h-3 text-blue-400 shrink-0 mt-0.5' />
                          <span className='break-words min-w-0'>
                            أونلاين • {addressDetails || 'توصيل محلي'}
                          </span>
                        </>
                      ) : (
                        <>
                          <MapPin className='w-3 h-3 text-emerald-400 shrink-0 mt-0.5' />
                          <span className='break-words min-w-0'>
                            {addressDetails || 'داخل القرية'}
                          </span>
                        </>
                      )}
                    </div>

                    <div className='pt-1.5 border-t border-white/10 flex items-center gap-1.5 min-w-0'>
                      {previewWaUrl ? (
                        <a
                          href={previewWaUrl}
                          target='_blank'
                          rel='noopener noreferrer'
                          className='flex-1 min-w-0 py-1.5 px-2.5 rounded-lg bg-emerald-600/25 border border-emerald-500/40 text-emerald-200 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 whitespace-nowrap'
                        >
                          <MessageCircle className='w-3 h-3 shrink-0' />
                          <span className='truncate'>واتساب (وصلني ناو)</span>
                        </a>
                      ) : null}
                      <a
                        href={`tel:${previewCampaignObj.contact_phone}`}
                        className='py-1.5 px-2.5 rounded-lg bg-blue-600/20 border border-blue-500/35 text-blue-200 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 shrink-0 whitespace-nowrap'
                      >
                        <Phone className='w-3 h-3 shrink-0' />
                        <span>اتصال</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          {/* ================================ */}
          {/* ================================ */}
          {/* ================================ */}
          {/* ================================ */}
          {/* ================================ */}
          {/* ================================ */}
          {/* ================================ */}
          {/* ================================ */}
          {/* ================================ */}
          {/* ================================ */}
          {/* ================================ */}
          {/* أزرار الحفظ والإلغاء */}
          <div className='pt-3 border-t border-white/10 flex items-center justify-end gap-2.5'>
            <button
              type='button'
              onClick={onClose}
              className='px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200 cursor-pointer'
            >
              إلغاء
            </button>
            <button
              type='submit'
              disabled={submitting || uploadingImage}
              className='px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white cursor-pointer disabled:opacity-50'
            >
              {submitting ? 'جاري الحفظ...' : 'حفظ الاشتراك والإعلان'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
