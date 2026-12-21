'use client';
import { NiceSelect, type NiceSelectOption } from '@/components/NiceSelect';

import React from 'react';
import {
  Search,
  Megaphone,
  CheckCircle2,
  Banknote,
  AlertCircle,
  Clock,
  Eye,
  MousePointerClick,
  Heart,
  RotateCcw,
} from 'lucide-react';
import type {
  AdCampaignRow,
  AdMerchantSubRow,
} from '@/lib/wasalny-ads/typesAndEngine';
import { isCampaignDeliverableNow } from '@/lib/wasalny-ads/typesAndEngine';

export interface AdsFilterState {
  search: string;
  tierFilter: 'all' | 'vip' | 'standard' | 'trial';
  statusFilter:
    | 'all'
    | 'deliverable_now'
    | 'has_remaining'
    | 'expiring_soon'
    | 'archived';
}
const tierFilterOptions: NiceSelectOption<AdsFilterState['tierFilter']>[] = [
  { value: 'all', label: 'كل الباقات' },
  { value: 'vip', label: 'باقة مميزة (VIP)' },
  { value: 'standard', label: 'باقة عادية' },
  { value: 'trial', label: 'تجربة محدودة' },
];

const statusFilterOptions: NiceSelectOption<AdsFilterState['statusFilter']>[] =
  [
    { value: 'all', label: 'كل الحالات' },
    { value: 'deliverable_now', label: 'شغال للناس الآن' },
    { value: 'has_remaining', label: 'عليه مبلغ متبقي' },
    { value: 'expiring_soon', label: 'قارب على الانتهاء' },
    { value: 'archived', label: 'الأرشيف / منتهي' },
  ];
interface AdsOverviewBoxesProps {
  subs: AdMerchantSubRow[];
  campaigns: AdCampaignRow[];
  filters: AdsFilterState;
  onChangeFilters: (next: AdsFilterState) => void;
}

export default function AdsOverviewBoxes({
  subs,
  campaigns,
  filters,
  onChangeFilters,
}: AdsOverviewBoxesProps) {
  const now = new Date();
  const threeDaysMs = 3 * 24 * 60 * 60 * 1000;

  const subMap = new Map<string, AdMerchantSubRow>();
  for (const s of subs) subMap.set(s.id, s);

  const activeSubsCount = subs.filter((s) =>
    ['active', 'expiring_soon'].includes(s.subscription_status),
  ).length;

  const totalCollected = subs.reduce(
    (acc, s) => acc + Number(s.paid_amount || 0),
    0,
  );
  const totalRemaining = subs.reduce(
    (acc, s) =>
      acc +
      Math.max(
        0,
        Number(
          s.remaining_amount ??
            Number(s.total_amount || 0) - Number(s.paid_amount || 0),
        ),
      ),
    0,
  );

  const expiringSoonCount = subs.filter((s) => {
    if (s.subscription_status === 'expiring_soon') return true;
    const endMs = new Date(s.ends_at).getTime();
    return (
      !Number.isNaN(endMs) &&
      endMs > now.getTime() &&
      endMs - now.getTime() <= threeDaysMs
    );
  }).length;

  const liveCampaignsCount = campaigns.filter(
    (c) =>
      isCampaignDeliverableNow(c, subMap.get(c.subscription_id), now)
        .deliverable,
  ).length;

  const totalViews = campaigns.reduce(
    (acc, c) => acc + Number(c.views_count || 0),
    0,
  );
  const totalClicks = campaigns.reduce(
    (acc, c) => acc + Number(c.contact_clicks_count || 0),
    0,
  );
  const totalLikesAndComments = campaigns.reduce(
    (acc, c) =>
      acc + Number(c.likes_count || 0) + Number(c.comments_count || 0),
    0,
  );

  const hasActiveFilter =
    filters.search.trim() !== '' ||
    filters.tierFilter !== 'all' ||
    filters.statusFilter !== 'all';

  return (
    <div className='space-y-3.5'>
      {/* بوكسات التحليلات الحقيقية */}
      <div className='grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5'>
        <div className='rounded-2xl bg-slate-900/75 border border-blue-500/25 p-3 space-y-1'>
          <div className='flex items-center justify-between text-[11px] font-bold text-blue-200'>
            <span>الاشتراكات النشطة</span>
            <Megaphone className='w-3.5 h-3.5 text-blue-400' />
          </div>
          <p className='text-xl font-black text-white'>{activeSubsCount}</p>
          <p className='text-[10px] text-slate-400'>
            إجمالي المسجل: {subs.length}
          </p>
        </div>

        <div className='rounded-2xl bg-slate-900/75 border border-emerald-500/25 p-3 space-y-1'>
          <div className='flex items-center justify-between text-[11px] font-bold text-emerald-200'>
            <span>شغال للناس الآن</span>
            <CheckCircle2 className='w-3.5 h-3.5 text-emerald-400' />
          </div>
          <p className='text-xl font-black text-white'>{liveCampaignsCount}</p>
          <p className='text-[10px] text-slate-400'>
            من أصل {campaigns.length} إعلان
          </p>
        </div>

        <div className='rounded-2xl bg-slate-900/75 border border-emerald-500/25 p-3 space-y-1'>
          <div className='flex items-center justify-between text-[11px] font-bold text-emerald-200'>
            <span>إجمالي المحصّل</span>
            <Banknote className='w-3.5 h-3.5 text-emerald-400' />
          </div>
          <p className='text-xl font-black text-emerald-300'>
            {totalCollected} ج
          </p>
          <p className='text-[10px] text-slate-400'>دفعات مؤكدة</p>
        </div>

        <div className='rounded-2xl bg-slate-900/75 border border-rose-500/25 p-3 space-y-1'>
          <div className='flex items-center justify-between text-[11px] font-bold text-rose-200'>
            <span>إجمالي المتبقي</span>
            <AlertCircle className='w-3.5 h-3.5 text-rose-400' />
          </div>
          <p className='text-xl font-black text-rose-300'>{totalRemaining} ج</p>
          <p className='text-[10px] text-slate-400'>مستحقات لدى التجار</p>
        </div>

        <div className='rounded-2xl bg-slate-900/75 border border-blue-500/20 p-3 space-y-1'>
          <div className='flex items-center justify-between text-[11px] font-bold text-blue-200'>
            <span>قارب على الانتهاء</span>
            <Clock className='w-3.5 h-3.5 text-blue-400' />
          </div>
          <p className='text-xl font-black text-white'>{expiringSoonCount}</p>
          <p className='text-[10px] text-slate-400'>خلال 3 أيام أو أقل</p>
        </div>

        <div className='rounded-2xl bg-slate-900/75 border border-slate-700/80 p-3 space-y-1'>
          <div className='flex items-center justify-between text-[11px] font-bold text-slate-200'>
            <span>التفاعل والظهور</span>
            <Eye className='w-3.5 h-3.5 text-emerald-400' />
          </div>
          <p className='text-lg font-black text-white'>{totalViews}</p>
          <div className='flex items-center gap-2 text-[10px] text-slate-300'>
            <span className='inline-flex items-center gap-0.5'>
              <MousePointerClick className='w-3 h-3 text-blue-300' />
              {totalClicks}
            </span>
            <span className='inline-flex items-center gap-0.5'>
              <Heart className='w-3 h-3 text-rose-300' />
              {totalLikesAndComments}
            </span>
          </div>
        </div>
      </div>

      {/* شريط البحث والفلاتر */}
      <div className='rounded-2xl bg-slate-900/65 border border-white/10 p-3 flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between'>
        {/* === */}
        {/* === */}
        {/* === */}
        {/* === */}
        <div className='relative flex-1 min-w-0'>
          <Search className='w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none' />
          <input
            type='text'
            value={filters.search}
            onChange={(e) =>
              onChangeFilters({ ...filters, search: e.target.value })
            }
            title='ابحث باسم المحل، اسم التاجر، رقم الهاتف، أو عنوان الإعلان...'
            placeholder='ابحث باسم المحل، اسم التاجر، رقم الهاتف، أو عنوان الإعلان...'
            className='w-full pr-8 sm:pr-9 pl-3 py-2 rounded-xl bg-slate-950/70 border border-white/10 text-xs sm:text-sm text-white placeholder:text-[8.5px] sm:placeholder:text-xs placeholder:text-slate-500 placeholder:tracking-tight focus:outline-none focus:border-emerald-500/50'
          />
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
        <div className='flex flex-wrap items-center gap-2'>
          {/* === */}
          {/* === */}
          {/* === */}
          {/* === */}
          <div className='w-full sm:w-auto sm:min-w-[205px]'>
            <NiceSelect<AdsFilterState['tierFilter']>
              value={filters.tierFilter}
              onChange={(val) =>
                onChangeFilters({
                  ...filters,
                  tierFilter: val,
                })
              }
              options={tierFilterOptions}
              title='فلترة حسب الباقة'
              placeholder='كل الباقات'
              searchable={false}
              className='block w-full'
              buttonClassName='w-full min-h-[38px] px-3 py-2 rounded-xl bg-slate-950/70 border border-white/10 text-xs font-bold text-slate-200 text-right whitespace-normal break-words leading-snug [&_.truncate]:overflow-visible [&_.truncate]:text-clip [&_.truncate]:whitespace-normal focus:outline-none focus:border-blue-500/50'
              align='right'
            />
          </div>
          {/* === */}
          {/* === */}
          {/* === */}
          {/* === */}
          {/* === */}

          <div className='min-w-[155px] flex-1 sm:flex-initial sm:w-48'>
            <NiceSelect<AdsFilterState['statusFilter']>
              value={filters.statusFilter}
              onChange={(val) =>
                onChangeFilters({
                  ...filters,
                  statusFilter: val,
                })
              }
              options={statusFilterOptions}
              title='فلترة حسب الحالة'
              placeholder='كل الحالات'
              searchable={false}
              className='block w-full'
              buttonClassName='w-full px-3 py-2 rounded-xl bg-slate-950/70 border border-white/10 text-xs font-bold text-slate-200 focus:outline-none focus:border-emerald-500/50'
              align='right'
            />
          </div>

          {hasActiveFilter ? (
            <button
              type='button'
              onClick={() =>
                onChangeFilters({
                  search: '',
                  tierFilter: 'all',
                  statusFilter: 'all',
                })
              }
              className='px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-bold text-rose-200 inline-flex items-center gap-1 cursor-pointer shrink-0'
            >
              <RotateCcw className='w-3.5 h-3.5' />
              <span>تفريغ</span>
            </button>
          ) : null}
        </div>
        {/* ===== */}
        {/* ===== */}
        {/* ===== */}
        {/* ===== */}
        {/* ===== */}
        {/* ===== */}
        {/* ===== */}
        {/* ===== */}
        {/* ===== */}
        {/* ===== */}
        {/* ===== */}
      </div>
    </div>
  );
}
