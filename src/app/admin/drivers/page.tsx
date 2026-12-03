'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Search,
  ExternalLink,
  RefreshCw,
  FileDown,
  Eye,
  Send,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { generateDriverArchivePdf } from '@/lib/driver-docs';

interface AdminDriverRow {
  id: string;
  user_id: string;
  village_id: string;
  national_id_last4: string;
  vehicle_type: string;
  vehicle_plate: string | null;
  approval_status: 'pending' | 'approved' | 'rejected' | 'suspended';
  subscription_active: boolean;
  telegram_linked: boolean;
  telegram_display_name: string | null;
  id_card_cloudinary_url: string | null;
  completed_trips: number;
  created_at: string;
  profiles: {
    full_name: string;
    phone: string | null;
    email: string;
  } | null;
  villages: {
    name: string;
    telegram_chat_id: string | null;
  } | null;
}

export default function AdminDriversPage() {
  const [drivers, setDrivers] = useState<AdminDriverRow[]>([]);
  const [tab, setTab] = useState<'pending' | 'approved' | 'suspended'>(
    'pending',
  );
  const [groupSearch, setGroupSearch] = useState('');
  const [selectedDriver, setSelectedDriver] = useState<AdminDriverRow | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  async function loadDrivers() {
    setLoading(true);
    const supabase = createClient();
    const { data } = await supabase
      .from('drivers')
      .select(
        `
        id, user_id, village_id, national_id_last4, vehicle_type, vehicle_plate,
        approval_status, subscription_active, telegram_linked, telegram_display_name,
        id_card_cloudinary_url, completed_trips, created_at,
        profiles:user_id ( full_name, phone, email ),
        villages:village_id ( name, telegram_chat_id )
      `,
      )
      .order('created_at', { ascending: false });

    setDrivers((data as unknown as AdminDriverRow[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    loadDrivers();
  }, []);

  async function updateDriverStatus(
    driver: AdminDriverRow,
    nextStatus: 'approved' | 'rejected' | 'suspended',
  ) {
    setActionLoading(true);
    const supabase = createClient();

    await supabase
      .from('drivers')
      .update({
        approval_status: nextStatus,
        is_available: nextStatus === 'approved',
        updated_at: new Date().toISOString(),
      })
      .eq('id', driver.id);

    await supabase.from('audit_logs').insert({
      action_type: `DRIVER_${nextStatus.toUpperCase()}`,
      target_table: 'drivers',
      target_id: driver.id,
      metadata_json: JSON.stringify({
        driver_name: driver.profiles?.full_name,
        village: driver.villages?.name,
      }),
    });

    setActionLoading(false);
    setSelectedDriver(null);
    loadDrivers();
  }

  const filteredDrivers = drivers.filter((d) => {
    if (tab === 'suspended') {
      return (
        d.approval_status === 'suspended' || d.approval_status === 'rejected'
      );
    }
    return d.approval_status === tab;
  });

  // استخراج قائمة فريدة من القرى المرتبطة لفتح جروباتها بسرعة
  const villageGroups = Array.from(
    new Map(
      drivers
        .filter((d) => d.villages?.name)
        .map((d) => [
          d.village_id,
          {
            id: d.village_id,
            name: d.villages?.name || '',
            chatId: d.villages?.telegram_chat_id || '',
          },
        ]),
    ).values(),
  ).filter((g) =>
    g.name.toLowerCase().includes(groupSearch.trim().toLowerCase()),
  );

  return (
    <div className='space-y-6'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl font-extrabold text-white'>Drivers</h1>
          <p className='text-xs sm:text-sm text-slate-300'>
            مراجعة البيانات ومقارنة البطاقة قبل الاعتماد، ومتابعة جروبات
            تيليجرام القرى
          </p>
        </div>

        <button
          type='button'
          onClick={loadDrivers}
          className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer'
        >
          <RefreshCw className='w-3.5 h-3.5' />
          <span>Refresh</span>
        </button>
      </div>

      {/* تبويبات سريعة ومنظمة */}
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div className='flex items-center gap-2 p-1 rounded-xl bg-slate-900/60 border border-slate-400/15'>
          {(['pending', 'approved', 'suspended'] as const).map((t) => (
            <button
              key={t}
              type='button'
              onClick={() => setTab(t)}
              dir='ltr'
              className={`px-4 py-2 rounded-lg text-xs font-extrabold uppercase transition-colors cursor-pointer ${
                tab === t
                  ? 'bg-purple-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* بحث سريع في جروبات القرى */}
        <div className='relative w-full sm:w-64'>
          <Search className='w-4 h-4 text-slate-400 absolute right-3 top-2.5' />
          <input
            type='text'
            value={groupSearch}
            onChange={(e) => setGroupSearch(e.target.value)}
            placeholder='بحث باسم جروب القرية...'
            className='w-full pr-9 pl-3 py-2 rounded-xl bg-slate-900/60 border border-slate-400/20 text-xs text-white'
          />
        </div>
      </div>

      {/* شريط الوصول السريع لجروبات تيليجرام */}
      {villageGroups.length > 0 ? (
        <div className='flex flex-wrap items-center gap-2'>
          <span className='text-xs text-slate-300 font-bold flex items-center gap-1'>
            <Send className='w-3.5 h-3.5 text-blue-400' />
            <span>جروبات القرى:</span>
          </span>
          {villageGroups.map((g) => (
            <a
              key={g.id}
              href='https://t.me'
              target='_blank'
              rel='noopener noreferrer'
              className='px-3 py-1.5 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-400/30 text-blue-200 text-xs font-bold inline-flex items-center gap-1.5'
            >
              <span>{g.name}</span>
              <ExternalLink className='w-3 h-3' />
            </a>
          ))}
        </div>
      ) : null}

      {/* قائمة السائقين */}
      {loading ? (
        <div className='rounded-2xl glass-panel p-8 text-center text-slate-300 text-sm'>
          Loading Drivers...
        </div>
      ) : filteredDrivers.length === 0 ? (
        <div className='rounded-2xl glass-panel p-8 text-center text-slate-300 text-sm'>
          لا يوجد سائقون في هذا القسم حالياً.
        </div>
      ) : (
        <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
          {filteredDrivers.map((d) => (
            <div
              key={d.id}
              className='rounded-2xl glass-panel p-5 space-y-3 border-slate-400/20'
            >
              <div className='flex items-start justify-between gap-3'>
                <div className='space-y-1'>
                  <h3 className='text-base font-extrabold text-white'>
                    {d.profiles?.full_name || 'Driver'}
                  </h3>
                  <p className='text-xs text-slate-300'>
                    القرية: <strong>{d.villages?.name}</strong> • الهاتف:{' '}
                    <span dir='ltr'>{d.profiles?.phone || 'غير مسجل'}</span>
                  </p>
                  <p className='text-[11px] text-slate-400'>
                    وقت التقديم:{' '}
                    {new Date(d.created_at).toLocaleString('ar-EG', {
                      dateStyle: 'short',
                      timeStyle: 'medium',
                    })}
                  </p>
                </div>

                <span
                  dir='ltr'
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    d.telegram_linked
                      ? 'bg-blue-500/20 text-blue-200'
                      : 'bg-slate-500/20 text-slate-300'
                  }`}
                >
                  {d.telegram_linked
                    ? `TG: ${d.telegram_display_name || 'Linked'}`
                    : 'TG Pending'}
                </span>
              </div>

              <div className='flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-400/15'>
                <span className='text-xs text-slate-300'>
                  بطاقة: ****{d.national_id_last4} • {d.vehicle_type}
                </span>

                <button
                  type='button'
                  onClick={() => setSelectedDriver(d)}
                  className='px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer'
                >
                  <Eye className='w-3.5 h-3.5' />
                  <span>Review</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* نافذة المراجعة الدقيقة للسائق (Modal) */}
      {selectedDriver ? (
        <div className='fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4'>
          <div className='w-full max-w-2xl rounded-3xl glass-panel p-6 space-y-5 max-h-[90vh] overflow-y-auto'>
            <div className='flex items-center justify-between border-b border-slate-400/15 pb-3'>
              <h2 className='text-lg font-extrabold text-white'>
                مراجعة ملف السائق: {selectedDriver.profiles?.full_name}
              </h2>
              <button
                type='button'
                onClick={() => setSelectedDriver(null)}
                className='text-xs text-slate-300 hover:text-white px-2.5 py-1 rounded-lg bg-white/10 cursor-pointer'
              >
                Close
              </button>
            </div>

            <div className='grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-200 bg-slate-900/50 p-4 rounded-2xl'>
              <div>
                القرية: <strong>{selectedDriver.villages?.name}</strong>
              </div>
              <div>
                الهاتف:{' '}
                <strong dir='ltr'>{selectedDriver.profiles?.phone}</strong>
              </div>
              <div>
                آخر 4 أرقام للبطاقة:{' '}
                <strong>****{selectedDriver.national_id_last4}</strong>
              </div>
              <div>
                نوع المركبة: <strong>{selectedDriver.vehicle_type}</strong>
              </div>
              <div>
                حساب تيليجرام:{' '}
                <strong>
                  {selectedDriver.telegram_display_name || 'لم يربط البوت بعد'}
                </strong>
              </div>
              <div>
                التوقيت الدقيق:{' '}
                <strong>
                  {new Date(selectedDriver.created_at).toLocaleString('ar-EG', {
                    dateStyle: 'short',
                    timeStyle: 'medium',
                  })}
                </strong>
              </div>
            </div>

            {selectedDriver.id_card_cloudinary_url ? (
              <div className='space-y-2'>
                <p className='text-xs font-bold text-blue-300'>
                  صورة البطاقة المرفقة للمطابقة:
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedDriver.id_card_cloudinary_url}
                  alt='Driver ID Card'
                  className='max-h-72 rounded-2xl mx-auto border border-slate-400/20 object-contain'
                />
              </div>
            ) : (
              <p className='text-xs text-amber-300'>
                لم يتم رفع صورة سحابية؛ راجع ملف الـ PDF المحلي المحفوظ أثناء
                التقديم.
              </p>
            )}

            <div className='flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-400/15'>
              <button
                type='button'
                onClick={() =>
                  generateDriverArchivePdf({
                    driverId: selectedDriver.id,
                    fullName: selectedDriver.profiles?.full_name || 'Driver',
                    phone: selectedDriver.profiles?.phone || '',
                    nationalIdLast4: selectedDriver.national_id_last4,
                    villageName: selectedDriver.villages?.name || '',
                    vehicleType: selectedDriver.vehicle_type,
                    profileUrl: `${window.location.origin}/driver`,
                    idCardDataUrl: selectedDriver.id_card_cloudinary_url,
                  })
                }
                className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer'
              >
                <FileDown className='w-4 h-4 text-purple-300' />
                <span>Download PDF</span>
              </button>

              <div className='flex flex-wrap items-center gap-2'>
                <button
                  type='button'
                  disabled={actionLoading}
                  onClick={() => updateDriverStatus(selectedDriver, 'approved')}
                  className='px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer'
                >
                  <CheckCircle2 className='w-4 h-4' />
                  <span>Approve</span>
                </button>

                <button
                  type='button'
                  disabled={actionLoading}
                  onClick={() =>
                    updateDriverStatus(selectedDriver, 'suspended')
                  }
                  className='px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer'
                >
                  <XCircle className='w-4 h-4' />
                  <span>Suspend / Reject</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
