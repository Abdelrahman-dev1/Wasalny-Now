'use client';

import { useEffect, useState } from 'react';
import { ShieldAlert, Search, RefreshCw, CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface DisputeRow {
  id: string;
  ride_id: string | null;
  category: 'dispute' | 'lost_and_found' | 'safety_sos';
  details_text: string;
  last_lat: number | null;
  last_lng: number | null;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  created_at: string;
}

interface AuditLogRow {
  id: string;
  action_type: string;
  target_table: string;
  target_id: string | null;
  metadata_json: string;
  created_at: string;
}

export default function AdminAuditPage() {
  const [disputes, setDisputes] = useState<DisputeRow[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  async function loadAuditData() {
    setLoading(true);
    const supabase = createClient();
    const [disputesRes, logsRes] = await Promise.all([
      supabase
        .from('disputes')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(40),
      supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(40),
    ]);

    setDisputes((disputesRes.data as DisputeRow[]) || []);
    setLogs((logsRes.data as AuditLogRow[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    loadAuditData();
  }, []);

  async function resolveDispute(id: string) {
    const supabase = createClient();
    await supabase.from('disputes').update({ status: 'resolved' }).eq('id', id);
    loadAuditData();
  }

  const normalizedQuery = query.trim().toLowerCase();
  const filteredDisputes = disputes.filter(
    (d) =>
      !normalizedQuery ||
      d.details_text.toLowerCase().includes(normalizedQuery) ||
      (d.ride_id || '').toLowerCase().includes(normalizedQuery) ||
      d.category.toLowerCase().includes(normalizedQuery),
  );

  const filteredLogs = logs.filter(
    (l) =>
      !normalizedQuery ||
      l.action_type.toLowerCase().includes(normalizedQuery) ||
      (l.target_id || '').toLowerCase().includes(normalizedQuery) ||
      l.metadata_json.toLowerCase().includes(normalizedQuery),
  );

  return (
    <div className='space-y-6'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl font-extrabold text-white'>Audit & SOS</h1>
          <p className='text-xs sm:text-sm text-slate-300'>
            سجل الطوارئ والتحقيق والشكاوى والمفقودات مع بحث فوري
          </p>
        </div>

        <button
          type='button'
          onClick={loadAuditData}
          className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer'
        >
          <RefreshCw className='w-3.5 h-3.5' />
          <span>Refresh</span>
        </button>
      </div>

      {/* شريط بحث سريع */}
      <div className='relative max-w-md'>
        <Search className='w-4 h-4 text-slate-400 absolute right-3.5 top-3' />
        <input
          type='text'
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder='بحث برقم الرحلة أو نوع البلاغ أو التفاصيل...'
          className='w-full pr-10 pl-4 py-2.5 rounded-xl glass-panel border-slate-400/20 text-white text-sm'
        />
      </div>

      {loading ? (
        <div className='rounded-2xl glass-panel p-8 text-center text-slate-300 text-sm'>
          Loading Audit Data...
        </div>
      ) : (
        <div className='grid grid-cols-1 lg:grid-cols-2 gap-6'>
          {/* البلاغات والشكاوى والطوارئ */}
          <div className='rounded-2xl glass-panel p-5 space-y-4'>
            <h2 className='text-base font-extrabold text-white flex items-center gap-2'>
              <ShieldAlert className='w-4 h-4 text-rose-400' />
              <span>بلاغات الطوارئ والشكاوى والمفقودات</span>
            </h2>

            {filteredDisputes.length === 0 ? (
              <p className='text-xs text-slate-300 py-4'>
                لا توجد بلاغات مطابقة حالياً.
              </p>
            ) : (
              <div className='space-y-3'>
                {filteredDisputes.map((d) => (
                  <div
                    key={d.id}
                    className='p-4 rounded-xl bg-slate-900/55 border border-slate-400/15 space-y-2 text-xs'
                  >
                    <div className='flex items-center justify-between gap-2'>
                      <span
                        dir='ltr'
                        className='px-2.5 py-0.5 rounded-full font-bold bg-rose-500/20 text-rose-200 uppercase'
                      >
                        {d.category} • {d.status}
                      </span>
                      <span className='text-slate-400'>
                        {new Date(d.created_at).toLocaleString('ar-EG')}
                      </span>
                    </div>
                    <p className='text-slate-100 leading-relaxed'>
                      {d.details_text}
                    </p>
                    {d.last_lat && d.last_lng ? (
                      <p dir='ltr' className='text-blue-300 text-right'>
                        GPS: {d.last_lat}, {d.last_lng}
                      </p>
                    ) : null}
                    {d.status !== 'resolved' ? (
                      <div className='flex justify-end pt-1'>
                        <button
                          type='button'
                          onClick={() => resolveDispute(d.id)}
                          className='px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer'
                        >
                          <CheckCircle2 className='w-3.5 h-3.5' />
                          <span>Resolve</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* سجل العمليات الإدارية والعقوبات */}
          <div className='rounded-2xl glass-panel p-5 space-y-4'>
            <h2 className='text-base font-extrabold text-white'>
              سجل العمليات والإنذارات التلقائية
            </h2>

            {filteredLogs.length === 0 ? (
              <p className='text-xs text-slate-300 py-4'>
                لا توجد سجلات مطابقة حالياً.
              </p>
            ) : (
              <div className='space-y-2.5'>
                {filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className='p-3.5 rounded-xl bg-slate-900/55 border border-slate-400/15 text-xs space-y-1'
                  >
                    <div className='flex items-center justify-between gap-2'>
                      <span dir='ltr' className='font-bold text-purple-300'>
                        {log.action_type}
                      </span>
                      <span className='text-slate-400'>
                        {new Date(log.created_at).toLocaleString('ar-EG', {
                          dateStyle: 'short',
                          timeStyle: 'medium',
                        })}
                      </span>
                    </div>
                    <p
                      dir='ltr'
                      className='text-slate-300 text-right break-all'
                    >
                      {log.metadata_json}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
