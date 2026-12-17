'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  RefreshCw,
  MapPin,
  Truck,
  CheckCircle2,
  AlertTriangle,
  CalendarClock,
  UserCheck,
  Users,
  Package,
  ShoppingBag,
  TrendingUp,
  XCircle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Phone,
  Mail,
  Activity,
  Repeat,
  Banknote,
  FileText,
  UserPlus,
  Route,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useAdminProfile } from './AdminProfileContext';

interface DashboardMetrics {
  activeVillages: number;
  approvedDrivers: number;
  pendingDrivers: number;
  openDisputes: number;
}

interface RideAnalyticsRow {
  status: string;
  ride_type: string;
  offered_price_egp: number | null;
  final_price_egp: number | null;
  scheduled_for: string | null;
  round_trip_wait10: boolean | null;
  change_note: string | null;
  beneficiary_name: string | null;
  for_other_name: string | null;
  home_order_details: string | null;
  driver_id: string | null;
}

export default function AdminOverviewPage() {
  const adminProfile = useAdminProfile();

  const [metrics, setMetrics] = useState<DashboardMetrics>({
    activeVillages: 0,
    approvedDrivers: 0,
    pendingDrivers: 0,
    openDisputes: 0,
  });
  const [ridesRows, setRidesRows] = useState<RideAnalyticsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // فتح/غلق أقسام البوكسات (مفيدة جداً في الموبايل لتقليل السكرول)
  const [openSections, setOpenSections] = useState({
    core: false,
    typesAndStatus: false,
    detailsBreakdown: false,
  });

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  async function loadOverview(isRefresh = false) {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);

    try {
      const supabase = createClient();

      const [
        villagesRes,
        approvedDriversRes,
        pendingDriversRes,
        disputesRes,
        ridesRes,
      ] = await Promise.allSettled([
        supabase
          .from('villages')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true),
        supabase
          .from('drivers')
          .select('id', { count: 'exact', head: true })
          .eq('approval_status', 'approved'),
        supabase
          .from('drivers')
          .select('id', { count: 'exact', head: true })
          .eq('approval_status', 'pending'),
        supabase
          .from('disputes')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'open'),
        supabase
          .from('rides')
          .select(
            'status, ride_type, offered_price_egp, final_price_egp, scheduled_for, round_trip_wait10, change_note, beneficiary_name, for_other_name, home_order_details, driver_id',
          ),
      ]);

      const activeVillages =
        villagesRes.status === 'fulfilled' && !villagesRes.value.error
          ? villagesRes.value.count || 0
          : 0;
      const approvedDrivers =
        approvedDriversRes.status === 'fulfilled' &&
        !approvedDriversRes.value.error
          ? approvedDriversRes.value.count || 0
          : 0;
      const pendingDrivers =
        pendingDriversRes.status === 'fulfilled' &&
        !pendingDriversRes.value.error
          ? pendingDriversRes.value.count || 0
          : 0;
      const openDisputes =
        disputesRes.status === 'fulfilled' && !disputesRes.value.error
          ? disputesRes.value.count || 0
          : 0;

      setMetrics({
        activeVillages,
        approvedDrivers,
        pendingDrivers,
        openDisputes,
      });

      if (ridesRes.status === 'fulfilled') {
        if (ridesRes.value.error) {
          setLoadError(
            ridesRes.value.error.message || 'تعذر تحميل بيانات الرحلات',
          );
        } else {
          setRidesRows((ridesRes.value.data as RideAnalyticsRow[]) || []);
        }
      } else {
        setLoadError('تعذر الاتصال بقاعدة البيانات.');
      }
    } catch {
      setLoadError('حدث خطأ أثناء تحديث التحليلات.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadOverview(false);
  }, []);

  const stats = useMemo(() => {
    const totalRides = ridesRows.length;
    const completedList = ridesRows.filter((r) => r.status === 'completed');
    const cancelledList = ridesRows.filter((r) => r.status === 'cancelled');
    const expiredList = ridesRows.filter((r) => r.status === 'expired');
    const openList = ridesRows.filter((r) => r.status === 'open');
    const activeInFlight = ridesRows.filter((r) =>
      ['accepted', 'arrived', 'in_progress'].includes(r.status),
    );

    const passengerCount = ridesRows.filter(
      (r) => r.ride_type === 'passenger',
    ).length;
    const parcelCount = ridesRows.filter(
      (r) => r.ride_type === 'parcel',
    ).length;
    const homeOrdersCount = ridesRows.filter(
      (r) => r.ride_type === 'home_orders',
    ).length;

    const scheduledCount = ridesRows.filter((r) =>
      Boolean(r.scheduled_for),
    ).length;
    const roundTripCount = ridesRows.filter((r) =>
      Boolean(r.round_trip_wait10),
    ).length;
    const changeNoteCount = ridesRows.filter(
      (r) =>
        r.change_note &&
        r.change_note.trim() !== '' &&
        r.change_note.trim() !== 'none',
    ).length;
    const beneficiaryCount = ridesRows.filter((r) =>
      Boolean((r.beneficiary_name || r.for_other_name || '').trim()),
    ).length;
    const detailedOrdersCount = ridesRows.filter((r) =>
      Boolean((r.home_order_details || '').trim()),
    ).length;
    const assignedDriverCount = ridesRows.filter((r) =>
      Boolean(r.driver_id),
    ).length;
    const unassignedOpenCount = ridesRows.filter(
      (r) => !r.driver_id && r.status === 'open',
    ).length;

    const completedRevenueEgp = completedList.reduce(
      (sum, r) => sum + Number(r.final_price_egp ?? r.offered_price_egp ?? 0),
      0,
    );

    const avgCompletedPrice =
      completedList.length > 0
        ? Math.round(completedRevenueEgp / completedList.length)
        : 0;

    const completionRate =
      totalRides > 0
        ? Math.round((completedList.length / totalRides) * 100)
        : 0;

    const cancelRate =
      totalRides > 0
        ? Math.round((cancelledList.length / totalRides) * 100)
        : 0;

    return {
      totalRides,
      completedCount: completedList.length,
      cancelledCount: cancelledList.length,
      expiredCount: expiredList.length,
      openCount: openList.length,
      activeInFlightCount: activeInFlight.length,
      passengerCount,
      parcelCount,
      homeOrdersCount,
      scheduledCount,
      roundTripCount,
      changeNoteCount,
      beneficiaryCount,
      detailedOrdersCount,
      assignedDriverCount,
      unassignedOpenCount,
      completedRevenueEgp,
      avgCompletedPrice,
      completionRate,
      cancelRate,
    };
  }, [ridesRows]);

  return (
    <div className='space-y-4 sm:space-y-5 text-slate-100'>
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* واجهة ترحيبية - Command Header احترافي */}
      <div
        dir='rtl'
        className='relative overflow-hidden rounded-3xl bg-slate-900/60 backdrop-blur-xl border border-white/10 p-5 sm:p-6 shadow-2xl shadow-black/20'
      >
        {/* إضاءة خلفية ناعمة جداً لإعطاء عمق بصري */}
        <div className='pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-emerald-500/10 blur-3xl' />
        <div className='pointer-events-none absolute -bottom-24 -left-24 w-64 h-64 rounded-full bg-blue-500/10 blur-3xl' />
        {/* ================== */}
        {/* ================== */}
        {/* ================== */}
        {/* ================== */}

        <div className='relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sm:gap-5'>
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}
          {/* القسم الأيمن: الترحيب والحالة (الهوية الأساسية) */}
          <div className='flex items-start sm:items-center gap-2.5 sm:gap-4 min-w-0'>
            <div className='w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-gradient-to-br from-emerald-500/20 to-teal-500/5 border border-emerald-400/25 flex items-center justify-center shrink-0 shadow-inner mt-0.5 sm:mt-0'>
              <Activity className='w-4 h-4 sm:w-6 sm:h-6 text-emerald-400 animate-pulse drop-shadow-[0_0_8px_rgba(52,211,153,0.45)]' />
            </div>

            <div className='space-y-1 sm:space-y-1.5 min-w-0 flex-1'>
              <div className='flex items-center justify-between sm:justify-start gap-2'>
                <h1
                  dir='ltr'
                  className='text-sm sm:text-2xl font-black text-white tracking-tight leading-snug min-w-0'
                >
                  <span className='block text-[10px] sm:text-base font-bold text-slate-400 leading-none mb-0.5 sm:mb-1'>
                    Welcome back,
                  </span>
                  <span className='block text-sm sm:text-2xl leading-tight bg-gradient-to-r from-emerald-300 via-teal-300 to-cyan-300 bg-clip-text text-transparent break-words'>
                    {adminProfile.fullName}
                  </span>
                </h1>

                {/* شارة الحالة الحية مدمجة بجانب الاسم */}
                <span className='inline-flex items-center gap-1 px-2 py-0.5 sm:px-2.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[10px] sm:text-[11px] font-bold text-emerald-300 shrink-0 self-start sm:self-center'>
                  <span className='relative flex h-1.5 w-1.5 sm:h-2 sm:w-2'>
                    <span className='animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75' />
                    <span className='relative inline-flex rounded-full h-1.5 w-1.5 sm:h-2 sm:w-2 bg-emerald-400' />
                  </span>
                  مباشر
                </span>
              </div>

              <p className='text-[11px] sm:text-sm text-slate-400 leading-snug sm:leading-relaxed'>
                متابعة فورية لحركة الرحلات، حالة الأسطول، وتغطية القرى.
              </p>
            </div>
          </div>
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}
          {/* ================== */}

          {/* القسم الأيسر: أزرار الإجراءات السريعة */}
          <div className='grid grid-cols-2 sm:flex sm:items-center gap-2 sm:gap-2.5 w-full sm:w-auto lg:self-center shrink-0 pt-0.5 sm:pt-0'>
            <button
              type='button'
              onClick={() => void loadOverview(true)}
              disabled={refreshing}
              title='تحديث البيانات'
              className='h-8 sm:h-10 px-2.5 sm:px-3.5 rounded-lg sm:rounded-xl bg-white/[0.04] hover:bg-white/[0.09] active:scale-[0.98] border border-white/10 text-[11px] sm:text-xs font-bold text-slate-200 inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all cursor-pointer disabled:opacity-50'
            >
              <RefreshCw
                className={`w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-300 shrink-0 ${
                  refreshing ? 'animate-spin text-emerald-400' : ''
                }`}
              />
              <span className='truncate'>
                {refreshing ? 'جاري التحديث...' : 'تحديث'}
              </span>
            </button>

            <Link
              href='/admin/rides'
              className='h-8 sm:h-10 px-2.5 sm:px-4 rounded-lg sm:rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white text-[11px] sm:text-xs font-extrabold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all shadow-lg shadow-emerald-950/50 border border-emerald-400/20'
            >
              <Route className='w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0' />
              <span className='truncate'>سجل الرحلات</span>
              <ArrowLeft className='w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 opacity-80' />
            </Link>
          </div>
        </div>
        {/* ================== */}

        {/* ================== */}
        {/* ================== */}
        {/* ================== */}
        {/* ================== */}
        {/* ================== */}
        {/* ================== */}
      </div>

      {/* تنبيه الخطأ بتصميم أنظف */}
      {loadError ? (
        <div
          dir='rtl'
          className='rounded-2xl bg-rose-500/10 backdrop-blur-md border border-rose-500/25 px-4 py-3 text-xs font-bold text-rose-200 flex items-center justify-between gap-3'
        >
          <div className='flex items-center gap-2.5'>
            <span className='w-2 h-2 rounded-full bg-rose-500 shrink-0' />
            <span>{loadError}</span>
          </div>
          <button
            type='button'
            onClick={() => void loadOverview(true)}
            className='px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/20 text-rose-100 transition cursor-pointer shrink-0'
          >
            إعادة المحاولة
          </button>
        </div>
      ) : null}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}
      {/* ======================= */}

      {/* القسم الأول: المؤشرات الأساسية */}
      <div className='rounded-2xl glass-panel border border-blue-500/20 p-3.5 sm:p-4 space-y-3'>
        <button
          type='button'
          onClick={() => toggleSection('core')}
          className='w-full flex items-center justify-between text-right cursor-pointer'
        >
          <span className='text-xs sm:text-sm font-extrabold text-blue-200 flex items-center gap-2'>
            <Activity className='w-4 h-4 text-blue-400' />
            <span>المؤشرات الأساسية للقرى والسائقين والتنبيهات</span>
          </span>
          <span className='sm:hidden text-slate-400'>
            {openSections.core ? (
              <ChevronUp className='w-4 h-4' />
            ) : (
              <ChevronDown className='w-4 h-4' />
            )}
          </span>
        </button>

        <div
          className={`${openSections.core ? 'grid' : 'hidden'} sm:grid grid-cols-2 lg:grid-cols-4 gap-3`}
        >
          <div className='rounded-xl bg-white/5 border border-blue-500/25 p-3.5 space-y-1.5'>
            <div className='flex items-center justify-between text-[11px] text-blue-200 font-bold'>
              <span>القرى النشطة</span>
              <MapPin className='w-3.5 h-3.5 text-blue-400' />
            </div>
            <p className='text-2xl font-black text-white'>
              {loading ? '...' : metrics.activeVillages}
            </p>
            <Link
              href='/admin/villages'
              className='inline-flex items-center gap-1 text-[11px] text-blue-300 hover:underline'
            >
              <span>إدارة القرى</span>
              <ArrowLeft className='w-3 h-3' />
            </Link>
          </div>

          <div className='rounded-xl bg-white/5 border border-emerald-500/25 p-3.5 space-y-1.5'>
            <div className='flex items-center justify-between text-[11px] text-emerald-200 font-bold'>
              <span>السائقون المعتمدون</span>
              <Truck className='w-3.5 h-3.5 text-emerald-400' />
            </div>
            <p className='text-2xl font-black text-white'>
              {loading ? '...' : metrics.approvedDrivers}
            </p>
            <p className='text-[11px] text-slate-400'>
              بانتظار المراجعة:{' '}
              <strong className='text-blue-300'>
                {metrics.pendingDrivers}
              </strong>
            </p>
          </div>

          <div className='rounded-xl bg-white/5 border border-emerald-500/25 p-3.5 space-y-1.5'>
            <div className='flex items-center justify-between text-[11px] text-emerald-200 font-bold'>
              <span>الرحلات المكتملة</span>
              <CheckCircle2 className='w-3.5 h-3.5 text-emerald-400' />
            </div>
            <p className='text-2xl font-black text-white'>
              {loading ? '...' : stats.completedCount}
            </p>
            <p className='text-[11px] text-slate-400'>
              إتمام{' '}
              <strong className='text-emerald-300'>
                {stats.completionRate}%
              </strong>{' '}
              •{' '}
              <strong className='text-emerald-300'>
                {stats.completedRevenueEgp} ج
              </strong>
            </p>
          </div>

          <div className='rounded-xl bg-white/5 border border-rose-500/25 p-3.5 space-y-1.5'>
            <div className='flex items-center justify-between text-[11px] text-rose-200 font-bold'>
              <span>تنبيهات / بلاغات مفتوحة</span>
              <AlertTriangle className='w-3.5 h-3.5 text-rose-400' />
            </div>
            <p className='text-2xl font-black text-white'>
              {loading ? '...' : metrics.openDisputes}
            </p>
            <Link
              href='/admin/audit'
              className='inline-flex items-center gap-1 text-[11px] text-rose-300 hover:underline'
            >
              <span>سجل التدقيق</span>
              <ArrowLeft className='w-3 h-3' />
            </Link>
          </div>
        </div>
      </div>

      {/* القسم الثاني: توزيع الأنواع وحالات الطلبات والإيرادات */}

      <div className='rounded-2xl glass-panel border border-blue-500/20 p-3.5 sm:p-4 space-y-3'>
        <button
          type='button'
          onClick={() => toggleSection('typesAndStatus')}
          className='w-full flex items-center justify-between text-right cursor-pointer'
        >
          <span className='text-xs sm:text-sm font-extrabold text-emerald-200 flex items-center gap-2'>
            <TrendingUp className='w-4 h-4 text-emerald-400' />
            <span>تحليل الأنواع والحالات ومتوسط الأسعار</span>
          </span>
          <span className='sm:hidden text-slate-400'>
            {openSections.typesAndStatus ? (
              <ChevronUp className='w-4 h-4' />
            ) : (
              <ChevronDown className='w-4 h-4' />
            )}
          </span>
        </button>

        <div
          className={`${openSections.typesAndStatus ? 'grid' : 'hidden'} sm:grid grid-cols-1 md:grid-cols-3 gap-3`}
        >
          {/* أنواع الطلبات الثلاثة */}
          <div className='rounded-xl bg-white/5 border border-slate-800 p-3.5 space-y-2'>
            <span className='text-xs font-bold text-slate-200 block'>
              توزيع أنواع الطلبات (إجمالي {stats.totalRides})
            </span>
            <div className='grid grid-cols-3 gap-2 text-center'>
              <div className='rounded-lg bg-blue-500/10 border border-blue-500/25 p-2'>
                <Users className='w-3.5 h-3.5 text-blue-300 mx-auto mb-1' />
                <p className='text-sm font-black text-blue-200'>
                  {stats.passengerCount}
                </p>
                <p className='text-[10px] text-slate-400'>ركاب</p>
              </div>
              <div className='rounded-lg bg-emerald-500/10 border border-emerald-500/25 p-2'>
                <Package className='w-3.5 h-3.5 text-emerald-300 mx-auto mb-1' />
                <p className='text-sm font-black text-emerald-200'>
                  {stats.parcelCount}
                </p>
                <p className='text-[10px] text-slate-400'>أمانة</p>
              </div>
              <div className='rounded-lg bg-rose-500/10 border border-rose-500/25 p-2'>
                <ShoppingBag className='w-3.5 h-3.5 text-rose-300 mx-auto mb-1' />
                <p className='text-sm font-black text-rose-200'>
                  {stats.homeOrdersCount}
                </p>
                <p className='text-[10px] text-slate-400'>طلبات البيت</p>
              </div>
            </div>
          </div>

          {/* حالات الرحلات */}
          <div className='rounded-xl bg-white/5 border border-slate-800 p-3.5 space-y-2'>
            <div className='flex items-center justify-between text-xs font-bold text-slate-200'>
              <span>حالات التشغيل والإلغاء</span>
              <XCircle className='w-3.5 h-3.5 text-rose-400' />
            </div>
            <div className='grid grid-cols-2 gap-2 text-[11px]'>
              <div className='rounded-lg bg-white/[0.04] border border-slate-800 p-2 flex items-center justify-between'>
                <span className='text-slate-400'>مفتوحة</span>
                <strong className='text-blue-300 font-black'>
                  {stats.openCount}
                </strong>
              </div>
              <div className='rounded-lg bg-white/[0.04] border border-slate-800 p-2 flex items-center justify-between'>
                <span className='text-slate-400'>قيد التنفيذ</span>
                <strong className='text-emerald-300 font-black'>
                  {stats.activeInFlightCount}
                </strong>
              </div>
              <div className='rounded-lg bg-white/[0.04] border border-slate-800 p-2 flex items-center justify-between'>
                <span className='text-slate-400'>
                  ملغاة ({stats.cancelRate}%)
                </span>
                <strong className='text-rose-300 font-black'>
                  {stats.cancelledCount}
                </strong>
              </div>
              <div className='rounded-lg bg-white/[0.04] border border-slate-800 p-2 flex items-center justify-between'>
                <span className='text-slate-400'>منتهية</span>
                <strong className='text-slate-200 font-black'>
                  {stats.expiredCount}
                </strong>
              </div>
            </div>
          </div>

          {/* متوسط الأسعار والإيرادات */}
          <div className='rounded-xl bg-white/5 border border-slate-800 p-3.5 space-y-2'>
            <span className='text-xs font-bold text-slate-200 block'>
              القيمة المالية للمشاوير المكتملة
            </span>
            <div className='flex items-baseline justify-between'>
              <div>
                <p className='text-xl font-black text-emerald-300'>
                  {stats.completedRevenueEgp} ج
                </p>
                <p className='text-[10px] text-slate-400'>إجمالي المكتمل</p>
              </div>
              <div className='text-left'>
                <p className='text-lg font-black text-blue-300'>
                  {stats.avgCompletedPrice} ج
                </p>
                <p className='text-[10px] text-slate-400'>متوسط المشوار</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* القسم الثالث: تفاصيل كل ذرة (حجز مسبق، ذهاب وعودة، فكة، مستفيدين، تفاصيل، إسناد سائق) */}

      <div className='rounded-2xl glass-panel border border-blue-500/20 p-3.5 sm:p-4 space-y-3'>
        <button
          type='button'
          onClick={() => toggleSection('detailsBreakdown')}
          className='w-full flex items-center justify-between text-right cursor-pointer'
        >
          <span className='text-xs sm:text-sm font-extrabold text-blue-200 flex items-center gap-2'>
            <FileText className='w-4 h-4 text-emerald-400' />
            <span>تفاصيل المزايا والإسناد والمستفيدين في الطلبات</span>
          </span>
          <span className='sm:hidden text-slate-400'>
            {openSections.detailsBreakdown ? (
              <ChevronUp className='w-4 h-4' />
            ) : (
              <ChevronDown className='w-4 h-4' />
            )}
          </span>
        </button>

        <div
          className={`${openSections.detailsBreakdown ? 'grid' : 'hidden'} sm:grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5`}
        >
          <div className='rounded-xl bg-white/5 border border-blue-500/20 p-3 space-y-1'>
            <div className='flex items-center justify-between text-[11px] text-blue-200 font-bold'>
              <span>حجز مسبق</span>
              <CalendarClock className='w-3.5 h-3.5 text-blue-400' />
            </div>
            <p className='text-xl font-black text-white'>
              {stats.scheduledCount}
            </p>
          </div>

          <div className='rounded-xl bg-white/5 border border-emerald-500/20 p-3 space-y-1'>
            <div className='flex items-center justify-between text-[11px] text-emerald-200 font-bold'>
              <span>ذهاب وعودة</span>
              <Repeat className='w-3.5 h-3.5 text-emerald-400' />
            </div>
            <p className='text-xl font-black text-white'>
              {stats.roundTripCount}
            </p>
          </div>

          <div className='rounded-xl bg-white/5 border border-slate-800 p-3 space-y-1'>
            <div className='flex items-center justify-between text-[11px] text-slate-200 font-bold'>
              <span>ملاحظات فكة</span>
              <Banknote className='w-3.5 h-3.5 text-blue-300' />
            </div>
            <p className='text-xl font-black text-white'>
              {stats.changeNoteCount}
            </p>
          </div>

          <div className='rounded-xl bg-white/5 border border-emerald-500/20 p-3 space-y-1'>
            <div className='flex items-center justify-between text-[11px] text-emerald-200 font-bold'>
              <span>لشخص مستفيد</span>
              <UserCheck className='w-3.5 h-3.5 text-emerald-400' />
            </div>
            <p className='text-xl font-black text-white'>
              {stats.beneficiaryCount}
            </p>
          </div>

          <div className='rounded-xl bg-white/5 border border-slate-800 p-3 space-y-1'>
            <div className='flex items-center justify-between text-[11px] text-slate-200 font-bold'>
              <span>تفاصيل أمانة/بيت</span>
              <FileText className='w-3.5 h-3.5 text-emerald-300' />
            </div>
            <p className='text-xl font-black text-white'>
              {stats.detailedOrdersCount}
            </p>
          </div>

          <div className='rounded-xl bg-white/5 border border-rose-500/20 p-3 space-y-1'>
            <div className='flex items-center justify-between text-[11px] text-rose-200 font-bold'>
              <span>مفتوحة بلا سائق</span>
              <UserPlus className='w-3.5 h-3.5 text-rose-400' />
            </div>
            <p className='text-xl font-black text-white'>
              {stats.unassignedOpenCount}
            </p>
            <p className='text-[10px] text-slate-400'>
              مُسند لسائق: {stats.assignedDriverCount}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
