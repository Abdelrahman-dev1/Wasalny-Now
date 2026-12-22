'use client';

import { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Copy,
  Eye,
  Plus,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';

interface VillageItem {
  id: string;
  name: string;
}

interface RecipientRow {
  id?: string;
  label: string;
  role_note?: string | null;
  chat_id?: string | null;
  telegram_username?: string | null;
  is_active: boolean;
  link_mode: 'manual' | 'bot_start';
  connect_token?: string | null;
  village_scope: 'all' | 'selected';
  allowed_village_ids: string[];
  notify_pre_expiry: boolean;
  notify_expired: boolean;
  notify_partial: boolean;
  notify_digests: boolean;
  notify_audit: boolean;
  last_error?: string | null;
}

interface ReminderSettings {
  enabled: boolean;
  pre_expiry_days: number;
  send_pre_expiry: boolean;
  send_on_expiry: boolean;
  send_post_expiry: boolean;
  post_expiry_days: number;
  notify_partial_payment: boolean;
  daily_digest: boolean;
  weekly_digest: boolean;
  weekly_digest_day: number;
  send_hour_local: number;
  quiet_hours_enabled: boolean;
  quiet_start_hour: number;
  quiet_end_hour: number;
  auto_deactivate_enabled: boolean;
  grace_days_after_expiry: number;
  audit_alerts_enabled: boolean;
  audit_large_payment_egp: number;
}

interface LogRow {
  id: string;
  event_type: string;
  chat_id: string;
  status: string;
  payload_preview?: string | null;
  error_message?: string | null;
  created_at: string;
}

const DEFAULT_SETTINGS: ReminderSettings = {
  enabled: true,
  pre_expiry_days: 1,
  send_pre_expiry: true,
  send_on_expiry: true,
  send_post_expiry: true,
  post_expiry_days: 1,
  notify_partial_payment: true,
  daily_digest: true,
  weekly_digest: true,
  weekly_digest_day: 5,
  send_hour_local: 9,
  quiet_hours_enabled: false,
  quiet_start_hour: 23,
  quiet_end_hour: 7,
  auto_deactivate_enabled: false,
  grace_days_after_expiry: 2,
  audit_alerts_enabled: true,
  audit_large_payment_egp: 500,
};
// ========
// ========
// ========
// ========
// ========
function formatHour12Cairo(hour24: number): string {
  const h = ((Number(hour24) % 24) + 24) % 24;
  const period = h >= 12 ? 'م' : 'ص';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:00 ${period}`;
}
// ========
// ========
// ========
// ========
export default function DriverTgReminderTab({
  driverId,
  driverName,
}: {
  driverId: string;
  driverName: string;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [botUsername, setBotUsername] = useState('');
  const [settings, setSettings] = useState<ReminderSettings>(DEFAULT_SETTINGS);
  const [recipients, setRecipients] = useState<RecipientRow[]>([]);
  const [villages, setVillages] = useState<VillageItem[]>([]);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [driverMuted, setDriverMuted] = useState(false);
  const [driverSnoozeUntil, setDriverSnoozeUntil] = useState<string | null>(
    null,
  );

  const [newLabel, setNewLabel] = useState('');
  const [newChatId, setNewChatId] = useState('');
  const [newRoleNote, setNewRoleNote] = useState('');
  const [newVillageScope, setNewVillageScope] = useState<'all' | 'selected'>(
    'all',
  );
  const [newVillages, setNewVillages] = useState<string[]>([]);

  async function loadAll() {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/driver-tg-reminders?driver_id=${encodeURIComponent(driverId)}`,
        { cache: 'no-store' },
      );
      const data = await res.json();
      if (data?.ok) {
        setBotUsername(data.botUsername || '');
        if (data.settings)
          setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
        setRecipients(data.recipients || []);
        setVillages(data.villages || []);
        setLogs(data.logs || []);
        setDriverMuted(Boolean(data.driverState?.tg_reminder_muted));
        setDriverSnoozeUntil(
          data.driverState?.tg_reminder_snooze_until || null,
        );
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driverId]);

  async function handleSaveSettings() {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/driver-tg-reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save_settings', settings }),
      });
      const data = await res.json();
      setFeedback(
        data?.ok ? 'تم حفظ إعدادات التذكير.' : data?.error || 'تعذر الحفظ.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleAddRecipient() {
    if (!newLabel.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/driver-tg-reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert_recipient',
          recipient: {
            label: newLabel.trim(),
            role_note: newRoleNote.trim() || null,
            chat_id: newChatId.trim() || null,
            is_active: true,
            link_mode: newChatId.trim() ? 'manual' : 'bot_start',
            village_scope: newVillageScope,
            allowed_village_ids: newVillages,
            notify_pre_expiry: true,
            notify_expired: true,
            notify_partial: true,
            notify_digests: true,
            notify_audit: true,
          },
        }),
      });
      const data = await res.json();
      if (data?.ok) {
        setNewLabel('');
        setNewChatId('');
        setNewRoleNote('');
        setNewVillages([]);
        setFeedback('تمت إضافة المستلم بنجاح.');
        await loadAll();
      } else {
        setFeedback(data?.error || 'تعذر إضافة المستلم.');
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleTestRecipient(id?: string) {
    if (!id) return;
    setFeedback(null);
    const res = await fetch('/api/admin/driver-tg-reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'test_recipient', id }),
    });
    const data = await res.json();
    setFeedback(
      data?.ok
        ? 'تم إرسال رسالة الاختبار بنجاح.'
        : data?.error || 'فشل الاختبار.',
    );
    await loadAll();
  }

  async function handleDeleteRecipient(id?: string) {
    if (!id) return;
    await fetch('/api/admin/driver-tg-reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_recipient', id }),
    });
    await loadAll();
  }

  async function handleDryRun() {
    setPreviewText(null);
    const res = await fetch('/api/admin/driver-tg-reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'dry_run', driver_id: driverId }),
    });
    const data = await res.json();
    const first = data?.previews?.[0]?.message;
    setPreviewText(
      first ||
        'لا توجد معاينة متاحة (تأكد من وجود تاريخ انتهاء للاشتراك لهذا السائق).',
    );
  }

  async function handleDriverFlag(payload: Record<string, unknown>) {
    await fetch('/api/admin/driver-tg-reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'driver_reminder_flags',
        driver_id: driverId,
        ...payload,
      }),
    });
    await loadAll();
  }

  if (loading) {
    return (
      <div className='p-4 rounded-xl bg-white/5 text-xs text-slate-300'>
        جاري تحميل إعدادات تذكير تيليجرام...
      </div>
    );
  }

  return (
    <div className='space-y-4 text-xs text-slate-200'>
      {feedback && (
        <div className='px-3 py-2 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 font-bold'>
          {feedback}
        </div>
      )}

      {/* تحكم خاص بالسائق الحالي */}
      <div className='p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2.5'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div className='flex items-center gap-2 font-extrabold text-white'>
            <Bell className='w-4 h-4 text-sky-400' />
            <span>تحكم التذكير للسائق: {driverName}</span>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <button
              type='button'
              onClick={() =>
                handleDriverFlag({ tg_reminder_muted: !driverMuted })
              }
              className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                driverMuted
                  ? 'bg-amber-600 text-white'
                  : 'bg-white/10 text-slate-200 hover:bg-white/15'
              }`}
            >
              {driverMuted ? 'إلغاء كتم التذكير' : 'كتم تذكير السائق'}
            </button>
            <button
              type='button'
              onClick={() => handleDriverFlag({ snooze_days: 2 })}
              className='px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 font-bold cursor-pointer'
            >
              تأجيل يومين
            </button>
            {driverSnoozeUntil && (
              <button
                type='button'
                onClick={() => handleDriverFlag({ clear_snooze: true })}
                className='px-2.5 py-1 rounded-lg bg-sky-600/80 hover:bg-sky-600 text-white font-bold cursor-pointer'
              >
                إلغاء التأجيل
              </button>
            )}
            <button
              type='button'
              onClick={handleDryRun}
              className='px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer'
            >
              <Eye className='w-3.5 h-3.5' />
              <span>معاينة رسالة</span>
            </button>
          </div>
        </div>
        {driverSnoozeUntil && (
          <p className='text-[11px] text-sky-300'>
            مؤجل حتى: {new Date(driverSnoozeUntil).toLocaleString('ar-EG')}
          </p>
        )}
        {previewText && (
          <pre className='p-3 rounded-lg bg-slate-950/80 border border-white/10 whitespace-pre-wrap text-[11px] text-slate-100 font-sans'>
            {previewText}
          </pre>
        )}
      </div>

      {/* إعدادات التذكير العامة */}
      <div className='p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-3'>
        <div className='flex items-center justify-between'>
          <h3 className='font-extrabold text-white'>
            إعدادات التذكير والأتمتة
          </h3>
          <label className='inline-flex items-center gap-2 font-bold cursor-pointer'>
            <input
              type='checkbox'
              checked={settings.enabled}
              onChange={(e) =>
                setSettings({ ...settings, enabled: e.target.checked })
              }
            />
            <span>تفعيل النظام</span>
          </label>
        </div>

        <div className='grid grid-cols-2 sm:grid-cols-4 gap-2.5'>
          <label className='space-y-1'>
            <span className='text-slate-400'>قبل الانتهاء (أيام)</span>
            <input
              type='number'
              min={0}
              max={30}
              value={settings.pre_expiry_days}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  pre_expiry_days: Number(e.target.value || 1),
                })
              }
              className='w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-white'
            />
          </label>
          <label className='space-y-1'>
            <span className='text-slate-400'>بعد الانتهاء (أيام)</span>
            <input
              type='number'
              min={1}
              max={30}
              value={settings.post_expiry_days}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  post_expiry_days: Number(e.target.value || 1),
                })
              }
              className='w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-white'
            />
          </label>
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          <label className='space-y-1'>
            <span className='text-slate-400'>
              ساعة الإرسال_
              {formatHour12Cairo(settings.send_hour_local)}
            </span>
            <input
              type='number'
              min={0}
              max={23}
              value={settings.send_hour_local}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  send_hour_local: Number(e.target.value || 9),
                })
              }
              className='w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-white'
            />
          </label>
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          {/* ==== */}
          <label className='space-y-1'>
            <span className='text-slate-400'>مهلة الإيقاف (أيام)</span>
            <input
              type='number'
              min={0}
              max={30}
              value={settings.grace_days_after_expiry}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  grace_days_after_expiry: Number(e.target.value || 2),
                })
              }
              className='w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-white'
            />
          </label>
        </div>

        <div className='flex flex-wrap gap-3 pt-1'>
          {[
            ['send_pre_expiry', 'تذكير مسبق'],
            ['send_on_expiry', 'يوم الانتهاء'],
            ['send_post_expiry', 'بعد الانتهاء'],
            ['notify_partial_payment', 'تنبيه سداد جزئي'],
            ['daily_digest', 'ملخص يومي'],
            ['weekly_digest', 'تقرير أسبوعي'],
            ['quiet_hours_enabled', 'ساعات هدوء'],
            ['auto_deactivate_enabled', 'إيقاف تلقائي بعد المهلة'],
            ['audit_alerts_enabled', 'تنبيهات تغييرات الأدمن'],
          ].map(([key, label]) => (
            <label
              key={key}
              className='inline-flex items-center gap-1.5 cursor-pointer'
            >
              <input
                type='checkbox'
                checked={Boolean(settings[key as keyof ReminderSettings])}
                onChange={(e) =>
                  setSettings({ ...settings, [key]: e.target.checked })
                }
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <button
          type='button'
          disabled={saving}
          onClick={handleSaveSettings}
          className='px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold cursor-pointer disabled:opacity-50'
        >
          {saving ? 'جاري الحفظ...' : 'حفظ إعدادات التذكير'}
        </button>
      </div>

      {/* مستلمو الإشعارات (أكتر من أدمن) */}
      <div className='p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-3'>
        <h3 className='font-extrabold text-white'>
          مستلمو الإشعارات (يدوي أو عبر /start)
        </h3>

        <div className='grid grid-cols-1 sm:grid-cols-4 gap-2'>
          <input
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder='اسم الأدمن / المشرف'
            className='px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-white'
          />
          <input
            value={newChatId}
            onChange={(e) => setNewChatId(e.target.value)}
            placeholder='Chat ID (اختياري لو هيربط بـ /start)'
            className='px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-white'
          />
          <input
            value={newRoleNote}
            onChange={(e) => setNewRoleNote(e.target.value)}
            placeholder='ملاحظة (مثال: حسابات / قرية)'
            className='px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-white'
          />
          <select
            value={newVillageScope}
            onChange={(e) =>
              setNewVillageScope(
                e.target.value === 'selected' ? 'selected' : 'all',
              )
            }
            className='px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-white'
          >
            <option value='all'>كل القرى</option>
            <option value='selected'>قرى محددة</option>
          </select>
        </div>

        {newVillageScope === 'selected' && villages.length > 0 && (
          <div className='flex flex-wrap gap-2'>
            {villages.map((v) => {
              const checked = newVillages.includes(v.id);
              return (
                <button
                  key={v.id}
                  type='button'
                  onClick={() =>
                    setNewVillages((prev) =>
                      checked
                        ? prev.filter((x) => x !== v.id)
                        : [...prev, v.id],
                    )
                  }
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    checked
                      ? 'bg-sky-600 text-white'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {v.name}
                </button>
              );
            })}
          </div>
        )}

        <button
          type='button'
          onClick={handleAddRecipient}
          className='px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer'
        >
          <Plus className='w-3.5 h-3.5' />
          <span>إضافة مستلم / توليد رابط ربط</span>
        </button>

        <div className='space-y-2 pt-1'>
          {recipients.map((rec) => {
            const startLink =
              botUsername && rec.connect_token
                ? `https://t.me/${botUsername}?start=adminsub_${rec.connect_token}`
                : null;
            return (
              <div
                key={rec.id}
                className='p-2.5 rounded-xl bg-slate-950/60 border border-white/10 flex flex-wrap items-center justify-between gap-2'
              >
                <div className='space-y-0.5'>
                  <div className='font-bold text-white'>
                    {rec.label}{' '}
                    <span className='text-[11px] text-slate-400'>
                      (
                      {rec.chat_id
                        ? `Chat ID: ${rec.chat_id}`
                        : 'بانتظار /start'}
                      )
                    </span>
                  </div>
                  {rec.last_error && (
                    <div className='text-[11px] text-rose-400'>
                      خطأ: {rec.last_error}
                    </div>
                  )}
                </div>

                <div className='flex flex-wrap items-center gap-1.5'>
                  {startLink && (
                    <button
                      type='button'
                      onClick={() => {
                        navigator.clipboard?.writeText(startLink);
                        setFeedback('تم نسخ رابط الربط /start.');
                      }}
                      className='px-2 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] inline-flex items-center gap-1 cursor-pointer'
                    >
                      <Copy className='w-3 h-3' />
                      <span>نسخ رابط الربط</span>
                    </button>
                  )}
                  <button
                    type='button'
                    onClick={() => handleTestRecipient(rec.id)}
                    className='px-2 py-1 rounded-lg bg-emerald-600/80 hover:bg-emerald-600 text-white text-[11px] inline-flex items-center gap-1 cursor-pointer'
                  >
                    <Send className='w-3 h-3' />
                    <span>اختبار</span>
                  </button>
                  <button
                    type='button'
                    onClick={() => handleDeleteRecipient(rec.id)}
                    className='px-2 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white text-[11px] inline-flex items-center gap-1 cursor-pointer'
                  >
                    <Trash2 className='w-3 h-3' />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* سجل الإشعارات */}
      <div className='p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-2'>
        <div className='flex items-baseline gap-2'>
          <h3 className='font-extrabold text-white'>آخر سجل إشعارات</h3>
          <span className='text-[11px] font-medium text-slate-400'>
            (يعرض آخر 12)
          </span>
        </div>{' '}
        {logs.length === 0 ? (
          <p className='text-slate-400'>لا توجد إشعارات مسجلة بعد.</p>
        ) : (
          // =======
          // =======
          // =======
          // =======
          // =======
          // =======
          // =======
          // =======
          <div className='space-y-1.5 max-h-64 overflow-y-auto pr-0.5'>
            {logs.slice(0, 12).map((log) => (
              <div
                key={log.id}
                className='px-2.5 py-2 rounded-lg bg-slate-950/60 border border-slate-800/70 space-y-1'
              >
                {/* السطر الأول: الحالة + النوع + التاريخ */}
                <div className='flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px]'>
                  <div className='flex items-center gap-1.5 min-w-0'>
                    {log.status === 'sent' ? (
                      <CheckCircle2 className='w-3.5 h-3.5 text-emerald-400 shrink-0' />
                    ) : (
                      <XCircle className='w-3.5 h-3.5 text-rose-400 shrink-0' />
                    )}
                    <span className='font-bold text-slate-200'>
                      {log.event_type}
                    </span>
                  </div>

                  <span className='inline-flex items-center gap-1 text-slate-400'>
                    <span aria-hidden='true'>🗓</span>
                    <span>
                      {new Date(log.created_at).toLocaleString('ar-EG', {
                        timeZone: 'Africa/Cairo',
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </span>
                </div>

                {/* السطر الثاني: تفاصيل الرسالة / Chat ID بدون قص */}
                <p className='text-[10px] leading-relaxed text-slate-400 break-words pr-5'>
                  {log.payload_preview || log.chat_id}
                </p>
              </div>
            ))}
          </div>
          // =========
          // =========
          // =========
          // =========
          // =========
          // =========
          // =========
          // =========
          // =========
        )}
      </div>
    </div>
  );
}
