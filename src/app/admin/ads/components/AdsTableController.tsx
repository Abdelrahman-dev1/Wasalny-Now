'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  ChevronLeft,
  MoveHorizontal,
  PlusCircle,
  MessageCircle,
  Edit3,
  Trash2,
  MessageSquare,
  BellRing,
  Eye,
  MousePointerClick,
  Heart,
  CalendarClock,
} from 'lucide-react';
import type {
  AdCampaignRow,
  AdMerchantSubRow,
} from '@/lib/wasalny-ads/typesAndEngine';
import {
  AD_PLACEMENT_LABELS,
  AD_PLAN_CONFIG,
  buildMerchantRenewalMessage,
  isCampaignDeliverableNow,
  normalizePhoneForWa,
} from '@/lib/wasalny-ads/typesAndEngine';

export interface AdCombinedRecord {
  sub: AdMerchantSubRow;
  campaign: AdCampaignRow | null;
}

interface AdsTableControllerProps {
  records: AdCombinedRecord[];
  onEditRecord: (record: AdCombinedRecord) => void;
  onDeleteRecord: (record: AdCombinedRecord) => void;
  onOpenEngagements: (campaign: AdCampaignRow, storeName: string) => void;
  onAddPayment: (subId: string, amount: number, note: string) => Promise<void>;
  onChangeDisplayOrder: (
    campaignId: string,
    nextOrder: number,
  ) => Promise<void> | void;
}

const DAY_SHORT_AR = [
  'أحد',
  'إثنين',
  'ثلاثاء',
  'أربعاء',
  'خميس',
  'جمعة',
  'سبت',
];

export default function AdsTableController({
  records,
  onEditRecord,
  onDeleteRecord,
  onOpenEngagements,
  onAddPayment,
  onChangeDisplayOrder,
}: AdsTableControllerProps) {
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [scrollPercent, setScrollPercent] = useState<number>(0);

  // نافذة صغيرة لتسجيل دفعة جديدة
  const [paymentSubId, setPaymentSubId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  const [paymentNote, setPaymentNote] = useState<string>('');
  const [savingPayment, setSavingPayment] = useState<boolean>(false);

  const tableScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCurrentPage(1);
  }, [records.length, pageSize]);

  const totalPages = Math.max(1, Math.ceil(records.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedRecords = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return records.slice(start, start + pageSize);
  }, [records, safePage, pageSize]);

  const handleTableScroll = () => {
    const el = tableScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) {
      setScrollPercent(0);
      return;
    }
    setScrollPercent(Math.round((el.scrollLeft / maxScroll) * 100));
  };

const handleSliderChange = (val: number) => {
  setScrollPercent(val);
  const el = tableScrollRef.current;
  if (!el) return;

  const maxScroll = el.scrollWidth - el.clientWidth;
  if (maxScroll <= 0) return;

  const isRtl = getComputedStyle(el).direction === 'rtl';
  el.scrollLeft = isRtl ? -((val / 100) * maxScroll) : (val / 100) * maxScroll;
};

  const handleConfirmPayment = async (subId: string) => {
    const numericAmount = Number(paymentAmount);
    if (!numericAmount || numericAmount <= 0) return;
    setSavingPayment(true);
    try {
      await onAddPayment(subId, numericAmount, paymentNote.trim());
      setPaymentSubId(null);
      setPaymentAmount('');
      setPaymentNote('');
    } finally {
      setSavingPayment(false);
    }
  };

  const now = new Date();

  return (
    <div className='rounded-2xl bg-slate-900/70 border border-white/10 overflow-hidden space-y-0'>
      {/* شريط التحكم العلوي: Pagination في الأعلى + Slider أفقي للجدول */}
      <div className='p-3.5 bg-slate-950/60 border-b border-white/10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3'>
        {/* Pagination علوي */}
        <div className='flex flex-wrap items-center justify-between sm:justify-start gap-2.5'>
          <span className='text-xs font-bold text-slate-300'>
            النتائج:{' '}
            <strong className='text-emerald-300'>{records.length}</strong>
          </span>

          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            className='px-2.5 py-1.5 rounded-xl bg-slate-900 border border-white/10 text-xs font-bold text-slate-200 focus:outline-none'
          >
            <option value={5}>5 / صفحة</option>
            <option value={10}>10 / صفحة</option>
            <option value={20}>20 / صفحة</option>
          </select>

          <div className='inline-flex items-center gap-1.5 bg-slate-900 border border-white/10 rounded-xl px-2 py-1'>
            <button
              type='button'
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className='p-1 rounded-lg hover:bg-white/10 disabled:opacity-35 text-slate-200 cursor-pointer disabled:cursor-not-allowed'
              title='الصفحة السابقة'
            >
              <ChevronRight className='w-4 h-4' />
            </button>
            <span className='text-xs font-extrabold text-white px-1.5'>
              {safePage} / {totalPages}
            </span>
            <button
              type='button'
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className='p-1 rounded-lg hover:bg-white/10 disabled:opacity-35 text-slate-200 cursor-pointer disabled:cursor-not-allowed'
              title='الصفحة التالية'
            >
              <ChevronLeft className='w-4 h-4' />
            </button>
          </div>
        </div>
        {/* ==== */}
        {/* ==== */}
        {/* ==== */}
        {/* ==== */}
        {/* ==== */}
        {/* Slider تحكم أفقي في حركة الجدول */}
        <div className='flex items-center gap-2.5 min-w-[220px] sm:min-w-[280px]'>
          <MoveHorizontal className='w-4 h-4 text-blue-400 shrink-0' />
          <span className='text-[11px] font-bold text-slate-400 shrink-0'>
            تحريك الجدول
          </span>
          <input
            type='range'
            min={0}
            max={100}
            value={scrollPercent}
            onChange={(e) => handleSliderChange(Number(e.target.value))}
            aria-label='شريط تمرير الجدول أفقياً'
            className='w-full accent-emerald-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg'
          />
          <span className='text-[11px] font-mono text-slate-300 w-9 text-left shrink-0'>
            {scrollPercent}%
          </span>
        </div>
        {/* === */}
        {/* === */}
        {/* === */}
        {/* === */}
        {/* === */}
      </div>

      {/* تسجيل دفعة سريعة إذا تم اختيار اشتراك */}
      {paymentSubId ? (
        <div className='p-3.5 bg-emerald-950/35 border-b border-emerald-500/25 flex flex-col sm:flex-row sm:items-center gap-2.5 justify-between'>
          <div className='flex flex-wrap items-center gap-2 flex-1'>
            <span className='text-xs font-extrabold text-emerald-200'>
              إضافة دفعة جديدة:
            </span>
            <input
              type='number'
              min='1'
              step='0.5'
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(e.target.value)}
              placeholder='المبلغ بالجنيه'
              className='w-32 px-3 py-1.5 rounded-xl bg-slate-950/80 border border-emerald-500/30 text-xs text-white focus:outline-none'
            />
            <input
              type='text'
              value={paymentNote}
              onChange={(e) => setPaymentNote(e.target.value)}
              placeholder='ملاحظة (مثلاً دفعة ثانية)'
              className='flex-1 min-w-[160px] px-3 py-1.5 rounded-xl bg-slate-950/80 border border-white/10 text-xs text-white focus:outline-none'
            />
          </div>
          <div className='flex items-center gap-2 shrink-0'>
            <button
              type='button'
              disabled={savingPayment}
              onClick={() => void handleConfirmPayment(paymentSubId)}
              className='px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white cursor-pointer disabled:opacity-50'
            >
              {savingPayment ? 'جاري الحفظ...' : 'تأكيد الدفعة'}
            </button>
            <button
              type='button'
              onClick={() => {
                setPaymentSubId(null);
                setPaymentAmount('');
                setPaymentNote('');
              }}
              className='px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200 cursor-pointer'
            >
              إلغاء
            </button>
          </div>
        </div>
      ) : null}

      {/* الجدول الأفقي القابل للتحريك */}
      <div
        ref={tableScrollRef}
        onScroll={handleTableScroll}
        className='relative overflow-x-auto overscroll-x-contain'
      >
        {paginatedRecords.length === 0 ? (
          <div className='p-10 text-center text-xs sm:text-sm text-slate-400'>
            لا توجد اشتراكات أو إعلانات مطابقة للفلاتر الحالية.
          </div>
        ) : (
          <table className='w-full min-w-[1050px] text-right border-collapse'>
            <thead>
              <tr className='border-b border-white/10 bg-slate-950/40 text-[11px] font-extrabold text-slate-300'>
                <th className='py-3 px-3.5'>المحل والتاجر</th>
                <th className='py-3 px-3'>الباقة والجدولة</th>
                <th className='py-3 px-3'>الترتيب</th>
                <th className='py-3 px-3'>الحسابات والدفعات</th>
                <th className='py-3 px-3'>حالة الظهور والصفحات</th>
                <th className='py-3 px-3'>التفاعل والإحصائيات</th>
                <th className='py-3 px-3'>التذكير</th>
                <th className='py-3 px-3.5 text-center'>إجراءات</th>
              </tr>
            </thead>
            <tbody className='divide-y divide-white/[0.06] text-xs'>
              {paginatedRecords.map(({ sub, campaign }) => {
                const remaining = Math.max(
                  0,
                  Number(
                    sub.remaining_amount ??
                      Number(sub.total_amount || 0) -
                        Number(sub.paid_amount || 0),
                  ),
                );
                const planMeta =
                  AD_PLAN_CONFIG[sub.plan_tier] || AD_PLAN_CONFIG.standard;
                const delivery = campaign
                  ? isCampaignDeliverableNow(campaign, sub, now)
                  : { deliverable: false, reason: 'بدون إعلان' };

                const daysLabel =
                  sub.schedule_mode === 'all_days'
                    ? 'كل الأيام'
                    : (sub.active_days || [])
                        .map((d) => DAY_SHORT_AR[d])
                        .filter(Boolean)
                        .join('، ') || 'أيام محددة';

                const waDigits = normalizePhoneForWa(
                  sub.whatsapp_phone || sub.phone,
                );
                const waRenewalHref = waDigits
                  ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
                      buildMerchantRenewalMessage(sub),
                    )}`
                  : null;

                return (
                  <tr
                    key={sub.id}
                    className='hover:bg-white/[0.03] transition-colors align-top'
                  >
                    {/* المحل والتاجر */}
                    <td className='py-3.5 px-3.5 space-y-1'>
                      <p className='font-black text-white text-sm'>
                        {sub.store_name}
                      </p>
                      <p className='text-slate-300 font-bold'>
                        {sub.merchant_name} • <span dir='ltr'>{sub.phone}</span>
                      </p>
                      <p className='text-[11px] text-slate-400'>
                        {sub.location_type === 'online'
                          ? 'أونلاين'
                          : sub.address_details || 'عنوان داخل القرية'}
                      </p>
                      {campaign ? (
                        <p className='text-[11px] text-blue-300 font-bold truncate max-w-[210px]'>
                          إعلان: {campaign.title}
                        </p>
                      ) : null}
                    </td>
                    {/* الباقة والجدولة */}
                    <td className='py-3.5 px-3 space-y-1.5'>
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                          sub.plan_tier === 'vip'
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/30'
                            : sub.plan_tier === 'trial'
                              ? 'bg-blue-500/15 text-blue-200 border border-blue-500/25'
                              : 'bg-slate-700/60 text-slate-200 border border-slate-600/40'
                        }`}
                      >
                        {planMeta.labelAr}
                      </span>
                      <p className='text-[11px] text-slate-300'>
                        الأيام:{' '}
                        <strong className='text-white'>{daysLabel}</strong>
                      </p>
                      {sub.time_window_enabled &&
                      sub.start_time_str &&
                      sub.end_time_str ? (
                        <p className='text-[11px] text-blue-300'>
                          الوقت: {sub.start_time_str} - {sub.end_time_str}
                        </p>
                      ) : null}
                      {(() => {
                        const endsDate = new Date(sub.ends_at);
                        const diffDays = Math.ceil(
                          (endsDate.getTime() - Date.now()) /
                            (1000 * 60 * 60 * 24),
                        );

                        const toneClass =
                          diffDays <= 0
                            ? 'bg-rose-500/15 border-rose-400/35 text-rose-200 icon-rose'
                            : diffDays <= 3
                              ? 'bg-amber-500/15 border-amber-400/35 text-amber-200 icon-amber'
                              : 'bg-emerald-500/10 border-emerald-400/25 text-emerald-200 icon-emerald';

                        const [bgBorderText, iconTone] =
                          diffDays <= 0
                            ? [
                                'bg-rose-500/15 border-rose-400/35 text-rose-200',
                                'text-rose-400',
                              ]
                            : diffDays <= 3
                              ? [
                                  'bg-amber-500/15 border-amber-400/35 text-amber-200',
                                  'text-amber-400',
                                ]
                              : [
                                  'bg-emerald-500/10 border-emerald-400/25 text-emerald-200',
                                  'text-emerald-400',
                                ];

                        return (
                          <div
                            title={`تاريخ الانتهاء: ${endsDate.toLocaleString('ar-EG')}`}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-bold tabular-nums whitespace-nowrap ${bgBorderText}`}
                          >
                            <CalendarClock
                              className={`w-3 h-3 shrink-0 ${iconTone}`}
                            />
                            <span className='opacity-80'>ينتهي:</span>
                            <span>
                              {endsDate.toLocaleDateString('ar-EG', {
                                year: 'numeric',
                                month: 'short',
                                day: 'numeric',
                              })}
                            </span>
                          </div>
                        );
                      })()}
                    </td>
                    {/* الترتيب */}
                    {/* الترتيب */}
                    <td className='py-3.5 px-3 whitespace-nowrap'>
                      {campaign ? (
                        <div className='inline-flex items-center gap-1 rounded-lg bg-slate-900/90 border border-white/10 p-1'>
                          <button
                            type='button'
                            onClick={() =>
                              onChangeDisplayOrder(
                                campaign.id,
                                Math.max(
                                  1,
                                  (campaign.display_order ?? 100) - 1,
                                ),
                              )
                            }
                            title='تقديم الإعلان (رقم أصغر = يظهر أولًا)'
                            className='w-6 h-6 rounded-md bg-slate-800 hover:bg-emerald-600 text-[10px] text-slate-200 hover:text-white transition cursor-pointer'
                          >
                            ▲
                          </button>
                          <input
                            key={`${campaign.id}-${campaign.display_order ?? 100}`}
                            type='number'
                            min={1}
                            defaultValue={campaign.display_order ?? 100}
                            aria-label='ترتيب الإعلان'
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.currentTarget.blur();
                              }
                            }}
                            onBlur={(e) => {
                              const next = Math.max(
                                1,
                                Number(e.currentTarget.value) || 100,
                              );
                              if (next !== (campaign.display_order ?? 100)) {
                                onChangeDisplayOrder(campaign.id, next);
                              }
                            }}
                            className='w-14 h-6 px-1.5 rounded-md bg-slate-950 border border-emerald-500/25 focus:border-emerald-400 focus:outline-none text-center text-[11px] font-bold text-emerald-300 tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none'
                          />
                          <button
                            type='button'
                            onClick={() =>
                              onChangeDisplayOrder(
                                campaign.id,
                                (campaign.display_order ?? 100) + 1,
                              )
                            }
                            title='تأخير الإعلان'
                            className='w-6 h-6 rounded-md bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-200 hover:text-white transition cursor-pointer'
                          >
                            ▼
                          </button>
                        </div>
                      ) : (
                        <span className='text-[11px] text-slate-500'>—</span>
                      )}
                    </td>
                    {/* الحسابات والدفعات */}
                    <td className='py-3.5 px-3 space-y-1'>
                      <div className='text-[11px] text-slate-300'>
                        الإجمالي:{' '}
                        <strong className='text-white'>
                          {sub.total_amount} ج
                        </strong>
                      </div>
                      <div className='text-[11px] text-emerald-300'>
                        المدفوع: <strong>{sub.paid_amount} ج</strong>
                      </div>
                      <div
                        className={`text-[11px] font-extrabold ${
                          remaining > 0 ? 'text-rose-300' : 'text-slate-400'
                        }`}
                      >
                        المتبقي: {remaining} ج
                      </div>
                      <button
                        type='button'
                        onClick={() => {
                          setPaymentSubId(sub.id);
                          setPaymentAmount('');
                          setPaymentNote('');
                        }}
                        className='mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[11px] font-bold text-emerald-200 cursor-pointer'
                      >
                        <PlusCircle className='w-3.5 h-3.5' />
                        <span>إضافة دفعة</span>
                      </button>
                    </td>
                    {/* حالة الظهور والصفحات */}
                    <td className='py-3.5 px-3 space-y-1.5'>
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                          delivery.deliverable
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {delivery.reason}
                      </span>
                      {campaign && Array.isArray(campaign.placements) ? (
                        <div className='flex flex-wrap gap-1 max-w-[200px]'>
                          {campaign.placements.map((p) => (
                            <span
                              key={p}
                              className='px-2 py-0.5 rounded-md bg-white/[0.06] text-[10px] text-slate-300'
                            >
                              {AD_PLACEMENT_LABELS[p] || p}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </td>
                    {/* التفاعل والإحصائيات */}
                    <td className='py-3.5 px-3 space-y-1.5'>
                      {campaign ? (
                        <>
                          <div className='flex items-center gap-2.5 text-[11px] text-slate-200 font-bold'>
                            <span className='inline-flex items-center gap-1'>
                              <Eye className='w-3.5 h-3.5 text-blue-400' />
                              {campaign.views_count || 0}
                            </span>
                            <span className='inline-flex items-center gap-1'>
                              <MousePointerClick className='w-3.5 h-3.5 text-emerald-400' />
                              {campaign.contact_clicks_count || 0}
                            </span>
                            <span className='inline-flex items-center gap-1'>
                              <Heart className='w-3.5 h-3.5 text-rose-400' />
                              {campaign.likes_count || 0}
                            </span>
                          </div>
                          <button
                            type='button'
                            onClick={() =>
                              onOpenEngagements(campaign, sub.store_name)
                            }
                            className='inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 text-[11px] font-bold text-blue-200 cursor-pointer'
                          >
                            <MessageSquare className='w-3.5 h-3.5' />
                            <span>
                              التعليقات ({campaign.comments_count || 0})
                            </span>
                          </button>
                        </>
                      ) : (
                        <span className='text-[11px] text-slate-500'>—</span>
                      )}
                    </td>
                    {/* التذكير */}
                    <td className='py-3.5 px-3 space-y-1'>
                      {sub.reminder_enabled && sub.reminder_at ? (
                        <>
                          <span className='inline-flex items-center gap-1 text-[11px] font-bold text-blue-300'>
                            <BellRing className='w-3.5 h-3.5 text-blue-400' />
                            <span>
                              {new Date(sub.reminder_at).toLocaleDateString(
                                'ar-EG',
                              )}
                            </span>
                          </span>
                          <p className='text-[10px] text-slate-400'>
                            {sub.reminder_sent
                              ? 'تم إرسال التذكير'
                              : 'بانتظار الكرون'}
                          </p>
                        </>
                      ) : (
                        <span className='text-[11px] text-slate-500'>
                          غير مفعل
                        </span>
                      )}
                    </td>
                    {/* إجراءات */}
                    <td className='py-3.5 px-3.5'>
                      <div className='flex items-center justify-center gap-1.5'>
                        {waRenewalHref ? (
                          <a
                            href={waRenewalHref}
                            target='_blank'
                            rel='noopener noreferrer'
                            title='رسالة واتساب جاهزة للتاجر'
                            className='p-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-200 transition'
                          >
                            <MessageCircle className='w-3.5 h-3.5' />
                          </a>
                        ) : null}

                        <button
                          type='button'
                          onClick={() => onEditRecord({ sub, campaign })}
                          title='تعديل الاشتراك والإعلان'
                          className='p-2 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 text-blue-200 transition cursor-pointer'
                        >
                          <Edit3 className='w-3.5 h-3.5' />
                        </button>

                        <button
                          type='button'
                          onClick={() => onDeleteRecord({ sub, campaign })}
                          title='حذف وحذف الصور من Cloudinary'
                          className='p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-200 transition cursor-pointer'
                        >
                          <Trash2 className='w-3.5 h-3.5' />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
