'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  RefreshCw,
  MapPin,
  Truck,
  Clock,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface DashboardMetrics {
  activeVillages: number;
  approvedDrivers: number;
  pendingDrivers: number;
  totalRides: number;
  completedRides: number;
  cancelledRides: number;
  openDisputes: number;
  estimatedRevenueEgp: number;
}

interface RecentRideRow {
  id: string;
  tracking_code: string;
  status: string;
  offered_price_egp: number;
  final_price_egp: number | null;
  created_at: string;
}

export default function AdminOverviewPage() {
  const [metrics, setMetrics] = useState<DashboardMetrics>({
    activeVillages: 0,
    approvedDrivers: 0,
    pendingDrivers: 0,
    totalRides: 0,
    completedRides: 0,
    cancelledRides: 0,
    openDisputes: 0,
    estimatedRevenueEgp: 0,
  });
  const [recentRides, setRecentRides] = useState<RecentRideRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  async function loadOverview(isRefresh = false) {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const supabase = createClient();

      const [
        villagesRes,
        approvedDriversRes,
        pendingDriversRes,
        ridesRes,
        disputesRes,
        recentRidesRes,
      ] = await Promise.all([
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
          .from('rides')
          .select('status, final_price_egp, offered_price_egp'),
        supabase
          .from('disputes')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'open'),
        supabase
          .from('rides')
          .select(
            'id, tracking_code, status, offered_price_egp, final_price_egp, created_at',
          )
          .order('created_at', { ascending: false })
          .limit(6),
      ]);

      const ridesList = ridesRes.data || [];
      const completed = ridesList.filter((r) => r.status === 'completed');
      const cancelled = ridesList.filter((r) => r.status === 'cancelled');
      const totalVolume = completed.reduce(
        (sum, r) => sum + (r.final_price_egp || r.offered_price_egp || 0),
        0,
      );

      setMetrics({
        activeVillages: villagesRes.count || 0,
        approvedDrivers: approvedDriversRes.count || 0,
        pendingDrivers: pendingDriversRes.count || 0,
        totalRides: ridesList.length,
        completedRides: completed.length,
        cancelledRides: cancelled.length,
        openDisputes: disputesRes.count || 0,
        estimatedRevenueEgp: totalVolume,
      });

      setRecentRides((recentRidesRes.data as RecentRideRow[]) || []);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadOverview(false);
  }, []);

  const acceptanceRate =
    metrics.totalRides > 0
      ? Math.round((metrics.completedRides / metrics.totalRides) * 100)
      : 0;

  return (
    <div className='space-y-6'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl font-extrabold text-white'>Overview</h1>
          <p className='text-xs sm:text-sm text-slate-300'>
            متابعة الأداء العام للقرى والسائقين والرحلات وحركة التشغيل
          </p>
        </div>

        <button
          type='button'
          onClick={() => loadOverview(true)}
          className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer'
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {/* 4 بطاقات أساسية واضحة بدون تكديس */}
      <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4'>
        <div className='rounded-2xl glass-panel p-5 border-purple-400/25 space-y-2'>
          <div className='flex items-center justify-between text-xs text-purple-200 font-bold'>
            <span>Active Villages</span>
            <MapPin className='w-4 h-4 text-purple-400' />
          </div>
          <p className='text-3xl font-extrabold text-white'>
            {loading ? '...' : metrics.activeVillages}
          </p>
          <Link
            href='/admin/villages'
            className='text-xs text-purple-300 hover:underline'
          >
            Manage Villages →
          </Link>
        </div>

        <div className='rounded-2xl glass-panel p-5 border-emerald-400/25 space-y-2'>
          <div className='flex items-center justify-between text-xs text-emerald-200 font-bold'>
            <span>Approved Drivers</span>
            <Truck className='w-4 h-4 text-emerald-400' />
          </div>
          <p className='text-3xl font-extrabold text-white'>
            {loading ? '...' : metrics.approvedDrivers}
          </p>
          <p className='text-xs text-slate-300'>
            في انتظار المراجعة:{' '}
            <strong className='text-amber-300'>{metrics.pendingDrivers}</strong>
          </p>
        </div>

        <div className='rounded-2xl glass-panel p-5 border-blue-400/25 space-y-2'>
          <div className='flex items-center justify-between text-xs text-blue-200 font-bold'>
            <span>Completed Rides</span>
            <CheckCircle2 className='w-4 h-4 text-blue-400' />
          </div>
          <p className='text-3xl font-extrabold text-white'>
            {loading ? '...' : metrics.completedRides}
          </p>
          <p className='text-xs text-slate-300'>
            نسبة الإتمام:{' '}
            <strong className='text-emerald-300'>{acceptanceRate}%</strong> •
            إجمالي المشاوير: {metrics.estimatedRevenueEgp} ج
          </p>
        </div>

        <div className='rounded-2xl glass-panel p-5 border-rose-400/25 space-y-2'>
          <div className='flex items-center justify-between text-xs text-rose-200 font-bold'>
            <span>Open Alerts / SOS</span>
            <AlertTriangle className='w-4 h-4 text-rose-400' />
          </div>
          <p className='text-3xl font-extrabold text-white'>
            {loading ? '...' : metrics.openDisputes}
          </p>
          <Link
            href='/admin/audit'
            className='text-xs text-rose-300 hover:underline'
          >
            Open Audit Log →
          </Link>
        </div>
      </div>

      {/* أحدث الرحلات */}
      <div className='rounded-2xl glass-panel p-5 space-y-4'>
        <div className='flex items-center justify-between'>
          <h2 className='text-base font-extrabold text-white flex items-center gap-2'>
            <Clock className='w-4 h-4 text-blue-400' />
            <span>أحدث الرحلات المسجلة</span>
          </h2>
          <span className='text-xs text-slate-400'>آخر 6 طلبات</span>
        </div>

        {recentRides.length === 0 ? (
          <p className='text-sm text-slate-300 py-4 text-center'>
            لا توجد رحلات مسجلة بعد. ابدأ بإضافة أول قرية من تبويب Villages.
          </p>
        ) : (
          <div className='overflow-x-auto'>
            <table className='w-full text-sm text-right'>
              <thead className='text-xs text-slate-300 border-b border-slate-400/15'>
                <tr>
                  <th className='py-2.5 px-3'>Code</th>
                  <th className='py-2.5 px-3'>Status</th>
                  <th className='py-2.5 px-3'>Price</th>
                  <th className='py-2.5 px-3'>Time</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-slate-400/10'>
                {recentRides.map((ride) => (
                  <tr key={ride.id} className='hover:bg-white/5'>
                    <td
                      dir='ltr'
                      className='py-2.5 px-3 font-bold text-blue-300 text-right'
                    >
                      {ride.tracking_code}
                    </td>
                    <td className='py-2.5 px-3'>
                      <span
                        dir='ltr'
                        className='px-2.5 py-0.5 rounded-full text-xs font-bold bg-white/10 text-slate-100 uppercase'
                      >
                        {ride.status}
                      </span>
                    </td>
                    <td className='py-2.5 px-3 font-bold text-emerald-300'>
                      {ride.final_price_egp || ride.offered_price_egp} ج
                    </td>
                    <td className='py-2.5 px-3 text-xs text-slate-400'>
                      {new Date(ride.created_at).toLocaleString('ar-EG')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
