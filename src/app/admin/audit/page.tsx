'use client';

import { useEffect, useState } from 'react';
import {
  PhoneCall,
  MessageCircle,
  MapPin,
  CheckCircle2,
  Ban,
  RotateCcw,
  Eye,
  CheckCheck,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface ReporterInfo {
  id: string;
  full_name: string | null;
  phone: string | null;
  is_banned?: boolean | null;
}

interface RideContextInfo {
  id: string;
  tracking_code: string;
  pickup_address: string;
  dropoff_address: string;
  status: string;
  customer_id: string;
  driver_id: string | null;
  cancel_reason?: string | null;
  driver_note?: string | null;
}

interface DisputeRow {
  id: string;
  ride_id: string | null;
  reporter_id: string | null;
  category: string;
  details_text: string;
  last_lat: number | null;
  last_lng: number | null;
  status: string;
  created_at: string;
  reporter?: ReporterInfo | null;
  ride?: RideContextInfo | null;
}

interface AuditLogRow {
  id: string;
  action_type: string;
  payload: Record<string, unknown> | null;
  created_at: string;
}

const SEEN_AUDIT_STORAGE_KEY = 'wasalny_admin_seen_audit_ids_v1';

function formatWhatsAppEgypt(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('01') && digits.length === 11) {
    digits = '2' + digits;
  } else if (digits.startsWith('1') && digits.length === 10) {
    digits = '20' + digits;
  }
  return digits;
}

export default function AdminAuditPage() {
  const [disputes, setDisputes] = useState<DisputeRow[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [seenIds, setSeenIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(SEEN_AUDIT_STORAGE_KEY);
        if (raw) {
          setSeenIds(JSON.parse(raw) as Record<string, boolean>);
        }
      } catch {
        // تجاهل خطأ القراءة
      }
    }
  }, []);

  function persistSeenIds(nextMap: Record<string, boolean>) {
    setSeenIds(nextMap);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          SEEN_AUDIT_STORAGE_KEY,
          JSON.stringify(nextMap),
        );
      } catch {
        // تجاهل خطأ الحفظ
      }
    }
  }

  function markLogSeen(id: string) {
    if (seenIds[id]) return;
    persistSeenIds({ ...seenIds, [id]: true });
  }

  function markAllLogsSeen() {
    const nextMap: Record<string, boolean> = { ...seenIds };
    for (const item of logs) {
      nextMap[item.id] = true;
    }
    persistSeenIds(nextMap);
  }

  async function loadAuditData() {
    setLoading(true);
    const supabase = createClient();

    const { data: disputesData } = await supabase
      .from('disputes')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    const rawDisputes = (disputesData as DisputeRow[]) || [];

    const reporterIds = Array.from(
      new Set(
        rawDisputes.map((d) => d.reporter_id).filter(Boolean) as string[],
      ),
    );
    const rideIds = Array.from(
      new Set(rawDisputes.map((d) => d.ride_id).filter(Boolean) as string[]),
    );

    const profilesMap: Record<string, ReporterInfo> = {};
    if (reporterIds.length > 0) {
      const { data: profs } = await supabase
        .from('profiles')
        .select('id, full_name, phone, is_banned')
        .in('id', reporterIds);
      for (const p of (profs as ReporterInfo[]) || []) {
        profilesMap[p.id] = p;
      }
    }

    const ridesMap: Record<string, RideContextInfo> = {};
    if (rideIds.length > 0) {
      const { data: rds } = await supabase
        .from('rides')
        .select(
          'id, tracking_code, pickup_address, dropoff_address, status, customer_id, driver_id, cancel_reason, driver_note',
        )
        .in('id', rideIds);
      for (const r of (rds as RideContextInfo[]) || []) {
        ridesMap[r.id] = r;
      }
    }

    const enriched = rawDisputes.map((d) => ({
      ...d,
      reporter: d.reporter_id ? profilesMap[d.reporter_id] || null : null,
      ride: d.ride_id ? ridesMap[d.ride_id] || null : null,
    }));

    setDisputes(enriched);

    const { data: logsData } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(60);

    setLogs((logsData as AuditLogRow[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    loadAuditData();
  }, []);

  async function handleResolveDispute(dispute: DisputeRow) {
    setBusyId(dispute.id);
    setStatusMsg(null);
    const supabase = createClient();
    const { error } = await supabase
      .from('disputes')
      .update({ status: 'resolved' })
      .eq('id', dispute.id);
    setBusyId(null);
    if (!error) {
      setStatusMsg('تم إغلاق البلاغ وتسجيله كمحلول.');
      loadAuditData();
    }
  }

  async function handleReopenRide(dispute: DisputeRow) {
    if (!dispute.ride_id) return;
    setBusyId(dispute.id);
    setStatusMsg(null);
    const supabase = createClient();
    const { error } = await supabase
      .from('rides')
      .update({
        status: 'open',
        driver_id: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', dispute.ride_id);
    setBusyId(null);
    if (!error) {
      setStatusMsg('تم إعادة فتح الرحلة لسائقين آخرين.');
      loadAuditData();
    }
  }

  async function handleBanReporter(dispute: DisputeRow) {
    if (!dispute.reporter_id) return;
    setBusyId(dispute.id);
    setStatusMsg(null);
    const supabase = createClient();
    const { error } = await supabase
      .from('profiles')
      .update({
        is_banned: true,
        ban_reason: `إجراء إداري بسبب بلاغ: ${dispute.details_text.slice(0, 120)}`,
      })
      .eq('id', dispute.reporter_id);
    setBusyId(null);
    if (!error) {
      setStatusMsg(
        `تم حظر حساب (${dispute.reporter?.full_name || 'مقدم البلاغ'}).`,
      );
      loadAuditData();
    }
  }

  const openDisputesCount = disputes.filter((d) => d.status === 'open').length;
  const unseenLogsCount = logs.filter((l) => !seenIds[l.id]).length;

  return (
    <div className='space-y-6'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-xl font-extrabold text-white'>
            الطوارئ، البلاغات، المفقودات، وسجل العمليات
          </h1>
          <p className='text-xs text-slate-300'>
            بلاغات مفتوحة:{' '}
            <strong className='text-rose-300'>{openDisputesCount}</strong> •
            أحداث سجل جديدة غير مراجعة:{' '}
            <strong className='text-amber-300'>{unseenLogsCount}</strong>
          </p>
        </div>

        {statusMsg ? (
          <span className='px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs font-bold'>
            {statusMsg}
          </span>
        ) : null}
      </div>

      {/* قسم البلاغات والطوارئ والمفقودات */}
      <div className='space-y-3'>
        <h2 className='text-base font-extrabold text-white'>
          بلاغات الطوارئ والشكاوى والمفقودات
        </h2>

        {loading ? (
          <div className='rounded-2xl glass-panel p-6 text-xs text-slate-300'>
            جاري تحميل البلاغات...
          </div>
        ) : disputes.length === 0 ? (
          <div className='rounded-2xl glass-panel p-6 text-xs text-slate-400'>
            لا توجد بلاغات مسجلة حالياً.
          </div>
        ) : (
          disputes.map((d) => {
            const phone = d.reporter?.phone || '';
            const waPhone = formatWhatsAppEgypt(phone);
            const hasCoords =
              typeof d.last_lat === 'number' && typeof d.last_lng === 'number';

            return (
              <div
                key={d.id}
                className='rounded-2xl glass-panel p-4 border border-slate-400/15 space-y-3 text-xs'
              >
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <div className='flex items-center gap-2'>
                    <span className='px-2.5 py-1 rounded-lg bg-purple-600/25 border border-purple-400/30 text-purple-200 font-extrabold'>
                      {d.category}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold ${
                        d.status === 'open'
                          ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      }`}
                    >
                      {d.status}
                    </span>
                  </div>
                  <span className='text-slate-400'>
                    {new Date(d.created_at).toLocaleString('ar-EG')}
                  </span>
                </div>

                <p className='text-sm font-bold text-white bg-slate-900/70 border border-slate-800 rounded-xl p-3 leading-relaxed'>
                  {d.details_text}
                </p>

                {/* بيانات مقدم البلاغ والتواصل المباشر */}
                <div className='rounded-xl bg-slate-900/50 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-3'>
                  <div>
                    <p className='font-bold text-slate-200'>
                      مقدم البلاغ:{' '}
                      <span className='text-white font-extrabold'>
                        {d.reporter?.full_name || 'مستخدم'}
                      </span>
                      {d.reporter?.is_banned ? (
                        <span className='mr-2 px-2 py-0.5 rounded bg-rose-600/30 text-rose-200 text-[10px] font-bold'>
                          محظور
                        </span>
                      ) : null}
                    </p>
                    <p className='text-slate-400 mt-0.5' dir='ltr'>
                      {phone || 'لا يوجد رقم هاتف مسجل'}
                    </p>
                    {d.ride ? (
                      <p className='text-slate-300 mt-1'>
                        الرحلة:{' '}
                        <strong dir='ltr'>{d.ride.tracking_code}</strong> • من{' '}
                        <strong>{d.ride.pickup_address}</strong> إلى{' '}
                        <strong>{d.ride.dropoff_address}</strong>
                      </p>
                    ) : null}
                  </div>

                  <div className='flex flex-wrap items-center gap-2'>
                    {phone ? (
                      <>
                        <a
                          href={`tel:${phone}`}
                          className='px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1'
                        >
                          <PhoneCall className='w-3.5 h-3.5' />
                          <span>اتصال</span>
                        </a>
                        {waPhone ? (
                          <a
                            href={`https://wa.me/${waPhone}`}
                            target='_blank'
                            rel='noopener noreferrer'
                            className='px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold inline-flex items-center gap-1'
                          >
                            <MessageCircle className='w-3.5 h-3.5' />
                            <span>واتساب</span>
                          </a>
                        ) : null}
                      </>
                    ) : null}

                    {hasCoords ? (
                      <a
                        href={`https://www.google.com/maps?q=${d.last_lat},${d.last_lng}`}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='px-3 py-1.5 rounded-xl bg-amber-600/25 hover:bg-amber-600/40 border border-amber-400/35 text-amber-200 font-bold inline-flex items-center gap-1'
                      >
                        <MapPin className='w-3.5 h-3.5' />
                        <span>موقع GPS</span>
                      </a>
                    ) : null}
                  </div>
                </div>

                {/* أزرار القرار الإداري */}
                <div className='flex flex-wrap items-center gap-2 pt-1'>
                  {d.status === 'open' ? (
                    <button
                      type='button'
                      disabled={busyId === d.id}
                      onClick={() => handleResolveDispute(d)}
                      className='px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer'
                    >
                      <CheckCircle2 className='w-3.5 h-3.5' />
                      <span>تم الحل / إغلاق البلاغ</span>
                    </button>
                  ) : null}

                  {d.ride_id ? (
                    <button
                      type='button'
                      disabled={busyId === d.id}
                      onClick={() => handleReopenRide(d)}
                      className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 font-bold inline-flex items-center gap-1.5 cursor-pointer'
                    >
                      <RotateCcw className='w-3.5 h-3.5 text-blue-300' />
                      <span>إعادة فتح الطلب</span>
                    </button>
                  ) : null}

                  {d.reporter_id && !d.reporter?.is_banned ? (
                    <button
                      type='button'
                      disabled={busyId === d.id}
                      onClick={() => handleBanReporter(d)}
                      className='px-3.5 py-2 rounded-xl bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/40 text-rose-200 font-bold inline-flex items-center gap-1.5 cursor-pointer'
                    >
                      <Ban className='w-3.5 h-3.5' />
                      <span>حظر مقدم البلاغ</span>
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* قسم سجل العمليات والإنذارات التلقائية */}
      <div className='space-y-3'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <h2 className='text-base font-extrabold text-white'>
            سجل العمليات والإنذارات التلقائية
          </h2>
          {unseenLogsCount > 0 ? (
            <button
              type='button'
              onClick={markAllLogsSeen}
              className='px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer'
            >
              <CheckCheck className='w-3.5 h-3.5' />
              <span>تحديد الكل كمقروء ({unseenLogsCount})</span>
            </button>
          ) : null}
        </div>

        <div className='space-y-2.5'>
          {logs.map((item) => {
            const isUnseen = !seenIds[item.id];
            return (
              <div
                key={item.id}
                onClick={() => markLogSeen(item.id)}
                className={`rounded-2xl glass-panel p-3.5 border text-xs space-y-1.5 transition cursor-pointer ${
                  isUnseen
                    ? 'border-amber-400/50 bg-amber-950/15'
                    : 'border-slate-400/15 opacity-90'
                }`}
              >
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <div className='flex items-center gap-2'>
                    <span dir='ltr' className='font-extrabold text-blue-300'>
                      {item.action_type}
                    </span>
                    {isUnseen ? (
                      <span className='px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-black text-[10px]'>
                        جديد
                      </span>
                    ) : null}
                  </div>

                  <div className='flex items-center gap-2'>
                    <span className='text-slate-400'>
                      {new Date(item.created_at).toLocaleString('ar-EG')}
                    </span>
                    {isUnseen ? (
                      <button
                        type='button'
                        onClick={(e) => {
                          e.stopPropagation();
                          markLogSeen(item.id);
                        }}
                        className='px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 font-bold inline-flex items-center gap-1 cursor-pointer'
                      >
                        <Eye className='w-3 h-3 text-emerald-300' />
                        <span>تمت المشاهدة</span>
                      </button>
                    ) : null}
                  </div>
                </div>

                {item.payload ? (
                  <pre
                    dir='ltr'
                    className='text-[11px] text-slate-300 bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5 overflow-x-auto'
                  >
                    {JSON.stringify(item.payload)}
                  </pre>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
