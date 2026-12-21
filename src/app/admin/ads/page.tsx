'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  RefreshCw,
  Megaphone,
  Banknote,
  BellRing,
  Zap,
  CheckCircle2,
  Copy,
  Clock,
  Calendar,
  MessageSquareText,
  AlertTriangle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type {
  AdCampaignRow,
  AdMerchantSubRow,
  AdPaymentLogRow,
} from '@/lib/wasalny-ads/typesAndEngine';
import {
  AD_PLAN_CONFIG,
  isCampaignDeliverableNow,
} from '@/lib/wasalny-ads/typesAndEngine';
import AdsOverviewBoxes, {
  type AdsFilterState,
} from './components/AdsOverviewBoxes';
import AdsTableController, {
  type AdCombinedRecord,
} from './components/AdsTableController';
import AdEditorModal, {
  type AdEditorSubmitPayload,
} from './components/AdEditorModal';
import AdEngagementsDrawer from './components/AdEngagementsDrawer';

type InternalTab = 'campaigns' | 'payments' | 'reminders' | 'packages';

interface ReminderJobRow {
  id: string;
  subscription_id: string;
  scheduled_for: string;
  status: string;
  telegram_message_preview: string | null;
  error_message: string | null;
  sent_at: string | null;
  created_at: string;
}

export default function AdminAdsManagementPage() {
  const [activeTab, setActiveTab] = useState<InternalTab>('campaigns');

  const [subs, setSubs] = useState<AdMerchantSubRow[]>([]);
  const [campaigns, setCampaigns] = useState<AdCampaignRow[]>([]);
  const [paymentLogs, setPaymentLogs] = useState<AdPaymentLogRow[]>([]);
  const [reminderJobs, setReminderJobs] = useState<ReminderJobRow[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedPkg, setCopiedPkg] = useState<boolean>(false);

  const [filters, setFilters] = useState<AdsFilterState>({
    search: '',
    tierFilter: 'all',
    statusFilter: 'all',
  });

  // نافذة الإضافة / التعديل
  const [editorOpen, setEditorOpen] = useState<boolean>(false);
  const [editingRecord, setEditingRecord] = useState<AdCombinedRecord | null>(
    null,
  );

  // درج التعليقات والتفاعلات
  const [engagementTarget, setEngagementTarget] = useState<{
    campaign: AdCampaignRow;
    storeName: string;
  } | null>(null);

  async function loadAllAdsData(isRefresh = false) {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg(null);

    try {
      const supabase = createClient();

      const [subsRes, campsRes, payRes, remRes] = await Promise.all([
        supabase
          .from('ad_merchants_subs')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('ad_campaigns')
          .select('*')
          .order('display_order', { ascending: true })
          .order('created_at', { ascending: true }),
        supabase
          .from('ad_payment_logs')
          .select('*')
          .order('paid_at', { ascending: false })
          .limit(150),
        supabase
          .from('ad_reminder_jobs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
      ]);

      if (subsRes.error) throw new Error(subsRes.error.message);
      if (campsRes.error) throw new Error(campsRes.error.message);

      setSubs((subsRes.data as AdMerchantSubRow[]) || []);
      setCampaigns((campsRes.data as AdCampaignRow[]) || []);
      setPaymentLogs((payRes.data as AdPaymentLogRow[]) || []);
      setReminderJobs((remRes.data as ReminderJobRow[]) || []);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'تعذر تحميل بيانات منظومة الإعلانات.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadAllAdsData(false);
  }, []);

  const subById = useMemo(() => {
    const map = new Map<string, AdMerchantSubRow>();
    for (const s of subs) map.set(s.id, s);
    return map;
  }, [subs]);

  const combinedRecords = useMemo<AdCombinedRecord[]>(() => {
    const campBySub = new Map<string, AdCampaignRow>();
    for (const c of campaigns) {
      if (!campBySub.has(c.subscription_id)) {
        campBySub.set(c.subscription_id, c);
      }
    }

    const now = new Date();
    const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
    const q = filters.search.trim().toLowerCase();

    return subs
      .map((sub) => ({
        sub,
        campaign: campBySub.get(sub.id) || null,
      }))
      .filter(({ sub, campaign }) => {
        if (
          filters.tierFilter !== 'all' &&
          sub.plan_tier !== filters.tierFilter
        ) {
          return false;
        }

        if (filters.statusFilter !== 'all') {
          const remaining = Math.max(
            0,
            Number(
              sub.remaining_amount ??
                Number(sub.total_amount || 0) - Number(sub.paid_amount || 0),
            ),
          );
          const endMs = new Date(sub.ends_at).getTime();
          const isExpiring =
            sub.subscription_status === 'expiring_soon' ||
            (!Number.isNaN(endMs) &&
              endMs > now.getTime() &&
              endMs - now.getTime() <= threeDaysMs);
          const isArchived =
            Boolean(campaign?.is_archived) ||
            sub.subscription_status === 'archived' ||
            sub.subscription_status === 'expired';
          const isDeliverable = campaign
            ? isCampaignDeliverableNow(campaign, sub, now).deliverable
            : false;

          if (filters.statusFilter === 'deliverable_now' && !isDeliverable)
            return false;
          if (filters.statusFilter === 'has_remaining' && remaining <= 0)
            return false;
          if (filters.statusFilter === 'expiring_soon' && !isExpiring)
            return false;
          if (filters.statusFilter === 'archived' && !isArchived) return false;
        }

        if (q) {
          const haystack = [
            sub.store_name,
            sub.merchant_name,
            sub.phone,
            sub.whatsapp_phone || '',
            sub.address_details || '',
            campaign?.title || '',
            campaign?.hook_body || '',
          ]
            .join(' ')
            .toLowerCase();

          if (!haystack.includes(q)) return false;
        }

        return true;
      });
  }, [subs, campaigns, filters]);

  async function destroyCloudinaryImages(publicIds: string[]) {
    for (const pid of publicIds) {
      if (!pid) continue;
      await fetch('/api/ads-media', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ public_id: pid }),
      }).catch(() => null);
    }
  }

  const handleSaveEditor = async (payload: AdEditorSubmitPayload) => {
    const supabase = createClient();
    const priorityWeight =
      AD_PLAN_CONFIG[payload.planTier]?.defaultPriority || 50;

    let subId = payload.subId;

    const subData = {
      merchant_name: payload.merchantName,
      store_name: payload.storeName,
      phone: payload.phone,
      whatsapp_phone: payload.whatsappPhone || null,
      location_type: payload.locationType,
      address_details: payload.addressDetails || null,
      plan_tier: payload.planTier,
      duration_type: payload.durationType,
      duration_days: payload.durationDays,
      schedule_mode: payload.scheduleMode,
      active_days: payload.activeDays,
      time_window_enabled: payload.timeWindowEnabled,
      start_time_str: payload.timeWindowEnabled ? payload.startTimeStr : null,
      end_time_str: payload.timeWindowEnabled ? payload.endTimeStr : null,
      starts_at: payload.startsAtIso,
      ends_at: payload.endsAtIso,
      subscription_status: payload.isArchived
        ? 'archived'
        : payload.isPausedManual
          ? 'paused'
          : 'active',
      total_amount: payload.totalAmount,
      payment_due_date: payload.paymentDueDate || null,
      reminder_enabled: payload.reminderEnabled,
      reminder_at: payload.reminderAtIso,
      reminder_note: payload.reminderNote || null,
      // إعادة تفعيل إرسال التذكير إذا تم تعديل موعده المستقبلي
      ...(payload.reminderEnabled && payload.reminderAtIso
        ? { reminder_sent: false }
        : {}),
      admin_notes: payload.adminNotes || null,
    };

    if (subId) {
      const { error } = await supabase
        .from('ad_merchants_subs')
        .update(subData)
        .eq('id', subId);
      if (error) throw new Error(error.message);
    } else {
      const { data: insertedSub, error } = await supabase
        .from('ad_merchants_subs')
        .insert(subData)
        .select('id')
        .single();
      if (error || !insertedSub) {
        throw new Error(error?.message || 'فشل إنشاء الاشتراك');
      }
      subId = insertedSub.id;

      if (payload.initialPaidAmount > 0) {
        await supabase.from('ad_payment_logs').insert({
          subscription_id: subId,
          amount: payload.initialPaidAmount,
          payment_method: 'cash',
          note: 'دفعة عند التعاقد',
        });
      }
    }

    const campaignData = {
      subscription_id: subId,
      title: payload.title,
      promo_badge: payload.promoBadge || null,
      hook_body: payload.hookBody,
      contact_phone: payload.contactPhone,
      contact_whatsapp: payload.contactWhatsapp || null,
      whatsapp_preset_prefix: payload.whatsappPresetPrefix,
      placements: payload.placements,
      priority_weight: priorityWeight,
      display_order: Number(payload.displayOrder) || 100,
      slide_duration_sec: payload.slideDurationSec,
      allow_comments: payload.allowComments,
      allow_reactions: payload.allowReactions,
      images: payload.images,
      is_active: !payload.isArchived,
      is_paused_manual: payload.isPausedManual,
      is_archived: payload.isArchived,
    };

    if (payload.campaignId) {
      const { error } = await supabase
        .from('ad_campaigns')
        .update(campaignData)
        .eq('id', payload.campaignId);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase
        .from('ad_campaigns')
        .insert(campaignData);
      if (error) throw new Error(error.message);
    }

    if (payload.removedPublicIds.length > 0) {
      await destroyCloudinaryImages(payload.removedPublicIds);
    }

    await loadAllAdsData(true);
  };

  const handleDeleteRecord = async (record: AdCombinedRecord) => {
    const confirmed = window.confirm(
      `هل أنت متأكد من حذف اشتراك وإعلان "${record.sub.store_name}" نهائياً مع مسح صوره من Cloudinary؟`,
    );
    if (!confirmed) return;

    const supabase = createClient();
    const publicIds = (record.campaign?.images || [])
      .map((img) => img.public_id)
      .filter(Boolean);

    const { error } = await supabase
      .from('ad_merchants_subs')
      .delete()
      .eq('id', record.sub.id);

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    if (publicIds.length > 0) {
      await destroyCloudinaryImages(publicIds);
    }

    await loadAllAdsData(true);
  };
// =============
// =============
// =============
// =============
const handleChangeDisplayOrder = async (
  campaignId: string,
  nextOrder: number,
) => {
  const supabase = createClient();
  const safeOrder = Math.max(1, Number(nextOrder) || 100);

  const { error } = await supabase
    .from('ad_campaigns')
    .update({
      display_order: safeOrder,
      updated_at: new Date().toISOString(),
    })
    .eq('id', campaignId);

  if (error) {
    console.error('Failed to update display_order:', error.message);
    return;
  }

  setCampaigns((prev) =>
    prev.map((c) =>
      c.id === campaignId ? { ...c, display_order: safeOrder } : c,
    ),
  );
};
// =============
// =============
// =============
// =============
// =============
// =============
// =============
  const handleAddPayment = async (
    subId: string,
    amount: number,
    note: string,
  ) => {
    const supabase = createClient();
    const { error } = await supabase.from('ad_payment_logs').insert({
      subscription_id: subId,
      amount,
      payment_method: 'cash',
      note: note || null,
    });
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    await loadAllAdsData(true);
  };

  const packagesComparisonText = [
    '📢 باقات الإعلانات والرعاية في منصة وصلني ناو:',
    '',
    '1️⃣ الباقة العادية (Standard):',
    '• ظهور في صفحات مختارة داخل المنصة.',
    '• عرض حتى 3 صور واضحة للمنتج أو المحل.',
    '• أزرار تواصل مباشرة (واتساب برسالة جاهزة + اتصال هاتفي).',
    '• مدة مرنة (أسبوع / نصف شهر / شهر / أيام محددة كالجمعة).',
    '',
    '2️⃣ الباقة المميزة (VIP):',
    '• ظهور في جميع صفحات المنصة الرئيسية والانتظار والتتبع والتقييم.',
    '• أولوية الظهور الأولى وتكرار أعلى أمام العملاء.',
    '• عرض حتى 6 صور عالية الوضوح + إمكانية تغيير العرض خلال الفترة.',
    '• تفاعل وإعجابات وتعليقات للعملاء لزيادة الثقة والانتشار.',
  ].join('\n');

  const handleCopyPackages = async () => {
    await navigator.clipboard?.writeText(packagesComparisonText);
    setCopiedPkg(true);
    setTimeout(() => setCopiedPkg(false), 2000);
  };

  return (
    <div dir='rtl' className='space-y-4 sm:space-y-5 text-slate-100'>
      {/* هيدر تبويب الإعلانات + التبويبات الداخلية المريحة */}
      <div className='rounded-3xl bg-slate-900/70 backdrop-blur-xl border border-white/10 p-4 sm:p-5 space-y-4 shadow-xl'>
        <div className='flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5'>
          <div className='flex items-center gap-3'>
            <div className='w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center shrink-0'>
              <Megaphone className='w-5 h-5 text-emerald-400' />
            </div>
            <div>
              <h1 className='text-lg sm:text-xl font-black text-white'>
                إدارة الإعلانات والرعاة والباقات
              </h1>
              <p className='text-xs text-slate-400'>
                تحكم كامل في الاشتراكات، الجداول، الدفعات، التذكيرات، والتعليقات
              </p>
            </div>
          </div>

          <div className='flex flex-wrap items-center gap-2'>
            <button
              type='button'
              onClick={() => void loadAllAdsData(true)}
              disabled={refreshing}
              className='h-10 px-3.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50'
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-emerald-400' : ''}`}
              />
              <span>تحديث</span>
            </button>

            <button
              type='button'
              onClick={() => {
                setEditingRecord(null);
                setEditorOpen(true);
              }}
              className='h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white inline-flex items-center gap-1.5 shadow-lg shadow-emerald-950/40 cursor-pointer'
            >
              <Plus className='w-4 h-4' />
              <span>إضافة اشتراك وإعلان</span>
            </button>
          </div>
        </div>

        {/* التبويبات الداخلية داخل الهيدر */}
        <div className='flex flex-wrap items-center gap-2 pt-2 border-t border-white/10'>
          <button
            type='button'
            onClick={() => setActiveTab('campaigns')}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
              activeTab === 'campaigns'
                ? 'bg-emerald-600 text-white shadow'
                : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-300'
            }`}
          >
            <Megaphone className='w-3.5 h-3.5' />
            <span>الاشتراكات والإعلانات ({subs.length})</span>
          </button>

          <button
            type='button'
            onClick={() => setActiveTab('payments')}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
              activeTab === 'payments'
                ? 'bg-blue-600 text-white shadow'
                : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-300'
            }`}
          >
            <Banknote className='w-3.5 h-3.5' />
            <span>سجل الدفعات ({paymentLogs.length})</span>
          </button>

          <button
            type='button'
            onClick={() => setActiveTab('reminders')}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
              activeTab === 'reminders'
                ? 'bg-blue-600 text-white shadow'
                : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-300'
            }`}
          >
            <BellRing className='w-3.5 h-3.5' />
            <span>سجل تذكيرات تيلجرام ({reminderJobs.length})</span>
          </button>

          <button
            type='button'
            onClick={() => setActiveTab('packages')}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
              activeTab === 'packages'
                ? 'bg-emerald-600 text-white shadow'
                : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-300'
            }`}
          >
            <Zap className='w-3.5 h-3.5' />
            <span>مقارنة الباقات للتجار</span>
          </button>
        </div>
      </div>

      {errorMsg ? (
        <div className='rounded-2xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-xs font-bold text-rose-200'>
          {errorMsg}
        </div>
      ) : null}

      {/* محتوى التبويب الأول: الاشتراكات والإعلانات */}
      {activeTab === 'campaigns' ? (
        <div className='space-y-4'>
          <AdsOverviewBoxes
            subs={subs}
            campaigns={campaigns}
            filters={filters}
            onChangeFilters={setFilters}
          />

          {loading ? (
            <div className='rounded-2xl bg-slate-900/60 border border-white/10 p-10 text-center text-xs text-slate-400'>
              جاري تحميل الاشتراكات والإعلانات...
            </div>
          ) : (
            <AdsTableController
              records={combinedRecords}
              onEditRecord={(rec) => {
                setEditingRecord(rec);
                setEditorOpen(true);
              }}
              onDeleteRecord={(rec) => void handleDeleteRecord(rec)}
              onOpenEngagements={(campaign, storeName) =>
                setEngagementTarget({ campaign, storeName })
              }
              onAddPayment={handleAddPayment}
              onChangeDisplayOrder={handleChangeDisplayOrder}
            />
          )}
        </div>
      ) : null}

      {/* محتوى التبويب الثاني: سجل الدفعات المالية */}
      {activeTab === 'payments' ? (
        <div className='rounded-2xl bg-slate-900/70 border border-white/10 overflow-x-auto'>
          {paymentLogs.length === 0 ? (
            <p className='p-8 text-center text-xs text-slate-400'>
              لا توجد دفعات مسجلة حتى الآن.
            </p>
          ) : (
            <table className='w-full min-w-[650px] text-right text-xs'>
              <thead>
                <tr className='border-b border-white/10 bg-slate-950/50 text-slate-300'>
                  <th className='py-3 px-4'>المحل / التاجر</th>
                  <th className='py-3 px-4'>المبلغ المدفوع</th>
                  <th className='py-3 px-4'>التاريخ</th>
                  <th className='py-3 px-4'>ملاحظة</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-white/[0.06]'>
                {paymentLogs.map((log) => {
                  const sub = subById.get(log.subscription_id);
                  return (
                    <tr key={log.id} className='hover:bg-white/[0.02]'>
                      <td className='py-3 px-4 font-bold text-white'>
                        {sub
                          ? `${sub.store_name} (${sub.merchant_name})`
                          : 'اشتراك محذوف'}
                      </td>
                      <td className='py-3 px-4 font-black text-emerald-300'>
                        {log.amount} ج
                      </td>
                      <td className='py-2.5 px-3 sm:px-4 whitespace-nowrap'>
                        <div className='inline-flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-1.5'>
                          {/* التاريخ */}
                          <span className='inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-500/10 border border-cyan-400/25 text-cyan-200 text-[11px] font-bold tabular-nums'>
                            <Calendar className='w-3 h-3 text-cyan-400 shrink-0' />
                            <span>
                              {new Date(log.paid_at).toLocaleDateString(
                                'ar-EG',
                                {
                                  year: 'numeric',
                                  month: 'short',
                                  day: 'numeric',
                                },
                              )}
                            </span>
                          </span>

                          {/* الوقت */}
                          <span className='inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/10 border border-amber-400/25 text-amber-200 text-[10px] sm:text-[11px] font-bold tabular-nums'>
                            <Clock className='w-3 h-3 text-amber-400 shrink-0' />
                            <span>
                              {new Date(log.paid_at).toLocaleTimeString(
                                'ar-EG',
                                {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                },
                              )}
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className='py-3 px-4 text-slate-400'>
                        {log.note || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : null}

      {/* محتوى التبويب الثالث: سجل تذكيرات الكرون وتيلجرام */}
      {activeTab === 'reminders' ? (
        <div className='rounded-2xl bg-slate-900/70 border border-white/10 overflow-x-auto'>
          {reminderJobs.length === 0 ? (
            <p className='p-8 text-center text-xs text-slate-400'>
              لم يتم تنفيذ أي مهام تذكير عبر الكرون حتى الآن.
            </p>
          ) : (
            <table className='w-full min-w-[700px] text-right text-xs'>
              <thead>
                <tr className='border-b border-white/10 bg-slate-950/50 text-slate-300'>
                  <th className='py-3 px-4'>المحل</th>
                  <th className='py-3 px-4'>الحالة</th>
                  <th className='py-3 px-4'>موعد التذكير</th>
                  <th className='py-3 px-4'>تفاصيل / خطأ</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-white/[0.06]'>
                {reminderJobs.map((job) => {
                  const sub = subById.get(job.subscription_id);
                  return (
                    <tr key={job.id}>
                      <td className='py-3 px-4 font-bold text-white'>
                        {sub ? sub.store_name : '—'}
                      </td>
                      <td className='py-3 px-4'>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            job.status === 'sent'
                              ? 'bg-emerald-500/20 text-emerald-200'
                              : 'bg-rose-500/20 text-rose-200'
                          }`}
                        >
                          {job.status === 'sent' ? 'تم الإرسال' : job.status}
                        </span>
                      </td>
                      <td className='py-2.5 px-3 sm:px-4 whitespace-nowrap'>
                        {job.scheduled_for ? (
                          <div className='inline-flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-1.5'>
                            {/* تاريخ الجدولة */}
                            <span
                              title={`موعد الجدولة الكامل: ${new Date(job.scheduled_for).toLocaleString('ar-EG')}`}
                              className='inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/10 border border-indigo-400/25 text-indigo-200 text-[11px] font-bold tabular-nums'
                            >
                              <Calendar className='w-3 h-3 text-indigo-400 shrink-0' />
                              <span>
                                {new Date(job.scheduled_for).toLocaleDateString(
                                  'ar-EG',
                                  {
                                    year: 'numeric',
                                    month: 'short',
                                    day: 'numeric',
                                  },
                                )}
                              </span>
                            </span>

                            {/* وقت الجدولة */}
                            <span className='inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/10 border border-amber-400/25 text-amber-200 text-[10px] sm:text-[11px] font-bold tabular-nums'>
                              <Clock className='w-3 h-3 text-amber-400 shrink-0' />
                              <span>
                                {new Date(job.scheduled_for).toLocaleTimeString(
                                  'ar-EG',
                                  {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  },
                                )}
                              </span>
                            </span>
                          </div>
                        ) : (
                          <span className='inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-800/80 border border-slate-700/70 text-slate-400 text-[11px] font-bold'>
                            غير مجدول
                          </span>
                        )}
                      </td>
                      <td className='py-2.5 px-3 sm:px-4 align-top min-w-[200px] max-w-[240px] sm:max-w-md lg:max-w-lg'>
                        {(() => {
                          const hasError = Boolean(job.error_message?.trim());
                          const content =
                            job.error_message ||
                            job.telegram_message_preview ||
                            '—';
                          const isEmpty = content === '—';

                          const toneClass = isEmpty
                            ? 'bg-slate-800/70 border-slate-700/60 text-slate-400'
                            : hasError
                              ? 'bg-rose-500/10 border-rose-400/30 text-rose-200'
                              : 'bg-sky-500/10 border-sky-400/25 text-sky-200';

                          return (
                            <div
                              title={content}
                              className={`inline-flex items-start gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] sm:text-xs font-medium leading-relaxed whitespace-normal break-words ${toneClass}`}
                            >
                              {hasError ? (
                                <AlertTriangle className='w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5' />
                              ) : !isEmpty ? (
                                <MessageSquareText className='w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5' />
                              ) : null}
                              <span className='min-w-0'>{content}</span>
                            </div>
                          );
                        })()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : null}

      {/* محتوى التبويب الرابع: مقارنة الباقات الجاهزة للتجار */}
      {activeTab === 'packages' ? (
        <div className='rounded-2xl bg-slate-900/70 border border-white/10 p-5 space-y-4'>
          <div className='flex items-center justify-between gap-3'>
            <h2 className='text-sm sm:text-base font-black text-white'>
              مقارنة الباقات الجاهزة للإرسال للتجار عبر واتساب
            </h2>
            <button
              type='button'
              onClick={() => void handleCopyPackages()}
              className='px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer'
            >
              {copiedPkg ? (
                <>
                  <CheckCircle2 className='w-4 h-4' />
                  <span>تم النسخ!</span>
                </>
              ) : (
                <>
                  <Copy className='w-4 h-4' />
                  <span>نسخ عرض الباقات</span>
                </>
              )}
            </button>
          </div>

          <div className='grid grid-cols-1 md:grid-cols-2 gap-4 text-xs'>
            <div className='rounded-2xl bg-slate-950/60 border border-white/10 p-4 space-y-2'>
              <h3 className='text-sm font-black text-blue-200'>
                الباقة العادية (Standard)
              </h3>
              <ul className='space-y-1.5 text-slate-300 list-disc list-inside'>
                <li>ظهور في صفحات مختارة داخل المنصة.</li>
                <li>حتى 3 صور واضحة للمنتج أو المحل.</li>
                <li>أزرار واتساب برسالة جاهزة واتصال مباشر.</li>
                <li>مرونة في المدة والأيام (أسبوع / شهر / جمعة فقط).</li>
              </ul>
            </div>

            <div className='rounded-2xl bg-slate-950/60 border border-emerald-500/30 p-4 space-y-2'>
              <h3 className='text-sm font-black text-emerald-300'>
                الباقة المميزة (VIP)
              </h3>
              <ul className='space-y-1.5 text-slate-200 list-disc list-inside'>
                <li>ظهور في جميع صفحات المنصة الرئيسية والانتظار والتتبع.</li>
                <li>أولوية الظهور الأولى وتكرار أعلى أمام العملاء.</li>
                <li>حتى 6 صور عالية الوضوح + مرونة تغيير العرض خلال المدة.</li>
                <li>تفاعل وإعجابات وتعليقات للعملاء لزيادة الثقة.</li>
              </ul>
            </div>
          </div>
        </div>
      ) : null}

      {/* نافذة إضافة / تعديل الاشتراك والإعلان */}
      <AdEditorModal
        isOpen={editorOpen}
        editingRecord={editingRecord}
        onClose={() => {
          setEditorOpen(false);
          setEditingRecord(null);
        }}
        onSubmit={handleSaveEditor}
      />

      {/* درج التعليقات والتفاعلات */}
      <AdEngagementsDrawer
        campaign={engagementTarget?.campaign || null}
        storeName={engagementTarget?.storeName || ''}
        onClose={() => setEngagementTarget(null)}
        onUpdated={() => void loadAllAdsData(true)}
      />
    </div>
  );
}
