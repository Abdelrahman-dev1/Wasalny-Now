'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Save, RefreshCw, CheckCircle2, MapPin, Search } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface VillageItem {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
  min_fare_egp: number;
  max_fare_egp: number;
  pricing_mode: 'auto' | 'manual';
  manual_base_fare_egp: number;
  voucher_value_egp: number;
  voucher_min_rides: number;
  subscription_enforced: boolean;
  monthly_driver_fee_egp: number;
  telegram_chat_id: string | null;
  telegram_group_url?: string | null;
  whatsapp_group_url: string | null;
  landmarks_json: string;
}

export default function AdminVillagesPage() {
  const [villages, setVillages] = useState<VillageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingVillage, setEditingVillage] = useState<VillageItem | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // حقول إضافة قرية جديدة
  const [newName, setNewName] = useState('');
  const [newMinFare, setNewMinFare] = useState(15);
  const [newMaxFare, setNewMaxFare] = useState(150);
  const [newTelegramChatId, setNewTelegramChatId] = useState('');
  const [newLandmarks, setNewLandmarks] = useState('');

  async function loadVillages() {
    setLoading(true);
    const supabase = createClient();
    const { data } = await supabase
      .from('villages')
      .select('*')
      .order('created_at', { ascending: true });
    setVillages((data as VillageItem[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    loadVillages();
  }, []);

  function buildSlug(name: string): string {
    const clean = name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9\u0600-\u06FF-]/g, '');
    return `${clean || 'village'}-${Date.now().toString(36).slice(-4)}`;
  }

  function parseLandmarksInput(raw: string): string {
    const items = raw
      .split(/[,،\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    return JSON.stringify(items);
  }

  function formatLandmarksForInput(jsonStr: string): string {
    try {
      const arr = JSON.parse(jsonStr) as string[];
      return Array.isArray(arr) ? arr.join('، ') : '';
    } catch {
      return '';
    }
  }
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  async function handleCreateVillage(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!newName.trim()) return;

    setSaving(true);
    setFeedback(null);
    const supabase = createClient();
    const { error } = await supabase.from('villages').insert({
      name: newName.trim(),
      slug: buildSlug(newName),
      min_fare_egp: Number(newMinFare) || 15,
      max_fare_egp: Number(newMaxFare) || 150,
      telegram_chat_id: newTelegramChatId.trim() || null,
      landmarks_json: parseLandmarksInput(newLandmarks),
    });

    setSaving(false);
    if (!error) {
      setNewName('');
      setNewTelegramChatId('');
      setNewLandmarks('');
      setShowAddForm(false);
      setFeedback('تمت إضافة القرية بنجاح.');
      loadVillages();
    }
  }
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============

  async function handleUpdateVillage(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingVillage) return;

    setSaving(true);
    setFeedback(null);
    const supabase = createClient();
    const { error } = await supabase
      .from('villages')
      .update({
        name: editingVillage.name.trim(),
        is_active: editingVillage.is_active,
        min_fare_egp: Number(editingVillage.min_fare_egp),
        max_fare_egp: Number(editingVillage.max_fare_egp),
        pricing_mode: editingVillage.pricing_mode,
        manual_base_fare_egp: Number(editingVillage.manual_base_fare_egp),
        voucher_value_egp: Number(editingVillage.voucher_value_egp),
        voucher_min_rides: Number(editingVillage.voucher_min_rides),
        subscription_enforced: editingVillage.subscription_enforced,
        monthly_driver_fee_egp: Number(editingVillage.monthly_driver_fee_egp),
        telegram_chat_id: editingVillage.telegram_chat_id?.trim() || null,
        telegram_group_url:
          (editingVillage.telegram_group_url || '').trim() || null,
        whatsapp_group_url: editingVillage.whatsapp_group_url?.trim() || null,
        landmarks_json: editingVillage.landmarks_json,
        updated_at: new Date().toISOString(),
      })
      .eq('id', editingVillage.id);

    setSaving(false);
    if (!error) {
      setEditingVillage(null);
      setFeedback('تم حفظ إعدادات القرية بنجاح.');
      loadVillages();
    }
  }
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
const [villageSearch, setVillageSearch] = useState('');

const normalizeVillageText = (val: unknown) =>
  String(val ?? '')
    .toLowerCase()
    .trim();

const filteredVillages = villages.filter((v) => {
  const q = normalizeVillageText(villageSearch);
  if (!q) return true;

  const nameMatch = normalizeVillageText(v.name).includes(q);

  const isActiveQuery = q === 'active' || q === 'نشط';
  const isPausedQuery = q === 'paused' || q === 'متوقف';

  const statusMatch =
    (v.is_active && isActiveQuery) || (!v.is_active && isPausedQuery);

  return nameMatch || statusMatch;
});



  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============
  // ===============

  return (
    <div className='space-y-6'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl font-extrabold text-white'>Villages</h1>
          <p className='text-xs sm:text-sm text-slate-300'>
            إدارة القرى، الأسعار الاسترشادية/اليدوية، الاشتراكات، وربط تيليجرام
          </p>
        </div>

        <div className='flex items-center gap-2'>
          <button
            type='button'
            onClick={loadVillages}
            className='px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer'
          >
            <RefreshCw className='w-3.5 h-3.5' />
            <span>Refresh</span>
          </button>

          <button
            type='button'
            onClick={() => setShowAddForm((prev) => !prev)}
            className='px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer'
          >
            <Plus className='w-4 h-4' />
            <span>Add Village</span>
          </button>
        </div>
      </div>

      {feedback ? (
        <div className='p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs sm:text-sm flex items-center gap-2'>
          <CheckCircle2 className='w-4 h-4 shrink-0' />
          <span>{feedback}</span>
        </div>
      ) : null}

      {showAddForm ? (
        <form
          onSubmit={handleCreateVillage}
          className='rounded-2xl glass-panel p-5 border-purple-400/30 space-y-4'
        >
          <h2 className='text-base font-extrabold text-white'>
            إضافة قرية جديدة
          </h2>
          <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3'>
            <div className='space-y-1'>
              <label className='text-xs text-slate-300 font-bold'>
                اسم القرية
              </label>
              <input
                type='text'
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder='مثال: ميت العطار'
                className='w-full px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm'
              />
            </div>

            <div className='space-y-1'>
              <label className='text-xs text-slate-300 font-bold'>
                الحد الأدنى للأجرة (ج)
              </label>
              <input
                type='number'
                min={5}
                value={newMinFare}
                onChange={(e) => setNewMinFare(Number(e.target.value))}
                className='w-full px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm'
              />
            </div>

            <div className='space-y-1'>
              <label className='text-xs text-slate-300 font-bold'>
                الحد الأقصى للأجرة (ج)
              </label>
              <input
                type='number'
                min={10}
                value={newMaxFare}
                onChange={(e) => setNewMaxFare(Number(e.target.value))}
                className='w-full px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm'
              />
            </div>

            <div className='space-y-1'>
              <label className='text-xs text-slate-300 font-bold'>
                Telegram Chat ID
              </label>
              <input
                type='text'
                dir='ltr'
                value={newTelegramChatId}
                onChange={(e) => setNewTelegramChatId(e.target.value)}
                placeholder='-1001234567890'
                className='w-full px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm text-right'
              />
            </div>

            <div className='space-y-1 sm:col-span-2 lg:col-span-4'>
              <label className='text-xs text-slate-300 font-bold'>
                معالم القرية السريعة (افصل بينها بفاصلة)
              </label>
              <input
                type='text'
                value={newLandmarks}
                onChange={(e) => setNewLandmarks(e.target.value)}
                placeholder='مثال: الوحدة الصحية، المسجد الكبير، موقف الميكروباص، المدرسة الإعدادية'
                className='w-full px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm'
              />
            </div>
          </div>

          <div className='flex justify-end gap-2'>
            <button
              type='button'
              onClick={() => setShowAddForm(false)}
              className='px-4 py-2 rounded-xl bg-white/10 text-slate-200 text-xs font-bold cursor-pointer'
            >
              Cancel
            </button>
            <button
              type='submit'
              disabled={saving}
              className='px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer'
            >
              <Save className='w-4 h-4' />
              <span>{saving ? 'Saving...' : 'Save'}</span>
            </button>
          </div>
        </form>
      ) : null}
      {/* ========= */}
      {/* ========= */}
      {/* ========= */}
      {/* ========= */}
      {/* ========= */}
      {/* بحث سريع باسم القرية أو حالة التشغيل */}
      <div className='relative w-full sm:w-80'>
        <Search className='w-4 h-4 text-slate-400 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2' />
        <input
          type='text'
          value={villageSearch}
          onChange={(e) => setVillageSearch(e.target.value)}
          placeholder='ابحث باسم القرية أو الحالة (نشط / متوقف)...'
          className='w-full pr-10 pl-8 py-2.5 rounded-2xl bg-slate-900/75 border border-slate-400/20 focus:border-purple-400/60 focus:ring-2 focus:ring-purple-500/20 outline-none text-xs text-white placeholder:text-slate-400 transition-all'
        />
        {villageSearch && (
          <button
            type='button'
            onClick={() => setVillageSearch('')}
            aria-label='مسح البحث'
            className='absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs px-1.5 py-0.5 rounded-lg hover:bg-slate-800/80 transition-colors cursor-pointer'
          >
            ✕
          </button>
        )}
      </div>

      {/* ========= */}
      {/* ========= */}
      {/* ========= */}
      {/* ========= */}
      {/* ========= */}
      {/* ========= */}
      {/* ========= */}
      {/* ========= */}
      {/* ========= */}
      {/* ========= */}
      {/* ========= */}
      {/* قائمة القرى في بطاقات منظمة ومضغوطة */}
      {loading ? (
        <div className='rounded-xl glass-panel p-6 text-center text-slate-300 text-xs sm:text-sm'>
          جاري تحميل بيانات القرى...
        </div>
      ) : villages.length === 0 ? (
        <div className='rounded-xl glass-panel p-6 text-center text-slate-300 text-xs sm:text-sm'>
          لا توجد قرى مضافة حتى الآن. اضغط على زر <strong>Add Village</strong>{' '}
          لإضافة أول قرية.
        </div>
      ) : filteredVillages.length === 0 ? (
        <div className='rounded-xl glass-panel p-6 text-center text-slate-300 text-xs sm:text-sm space-y-2'>
          <p>لا توجد قرى مطابقة لبحثك الحالي.</p>
          <button
            type='button'
            onClick={() => setVillageSearch('')}
            className='px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-purple-200 font-bold cursor-pointer transition-colors'
          >
            إعادة عرض كل القرى
          </button>
        </div>
      ) : (
        <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3'>
          {filteredVillages.map((v) => (
            <div
              key={v.id}
              className={`rounded-xl glass-panel p-3 sm:p-3.5 space-y-2.5 border transition-all ${
                v.is_active
                  ? 'border-slate-400/20 hover:border-purple-400/35'
                  : 'border-rose-500/25 bg-rose-950/10 hover:border-rose-400/40'
              }`}
            >
              {/* الصف العلوي: الاسم + الحالة + زر التعديل */}
              <div className='flex items-center justify-between gap-2'>
                <div className='flex items-center gap-1.5 min-w-0'>
                  <MapPin className='w-3.5 h-3.5 text-purple-400 shrink-0' />
                  <h3 className='text-sm sm:text-[15px] font-extrabold text-white truncate'>
                    {v.name}
                  </h3>
                  <span
                    dir='ltr'
                    className={`shrink-0 px-1.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold border leading-none ${
                      v.is_active
                        ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-200 border-rose-500/30'
                    }`}
                  >
                    {v.is_active ? 'ACTIVE' : 'PAUSED'}
                  </span>
                </div>

                <button
                  type='button'
                  onClick={() => setEditingVillage(v)}
                  className='shrink-0 px-2.5 py-1 rounded-lg bg-blue-600/25 hover:bg-blue-600/40 border border-blue-400/35 text-blue-200 text-[11px] font-bold cursor-pointer transition-colors'
                >
                  Edit
                </button>
              </div>

              {/* التفاصيل في شبكة مدمجة من صفين */}
              <div className='grid grid-cols-2 gap-x-2 gap-y-1.5 text-[11px] text-slate-300 bg-slate-900/50 border border-slate-400/10 px-2.5 py-2 rounded-lg'>
                <div className='truncate'>
                  الأجرة:{' '}
                  <span className='font-mono text-white font-bold tabular-nums'>
                    {v.min_fare_egp}-{v.max_fare_egp}
                  </span>{' '}
                  ج
                </div>

                <div className='truncate'>
                  التسعير:{' '}
                  <strong className='text-purple-200'>
                    {v.pricing_mode === 'auto'
                      ? 'Auto Avg'
                      : `${v.manual_base_fare_egp} ج`}
                  </strong>
                </div>

                <div className='truncate'>
                  الاشتراك:{' '}
                  <strong
                    className={
                      v.subscription_enforced
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                    }
                  >
                    {v.subscription_enforced
                      ? `${v.monthly_driver_fee_egp} ج/شهر`
                      : 'Free Trial'}
                  </strong>
                </div>

                <div className='truncate'>
                  تيليجرام:{' '}
                  <strong
                    className={
                      v.telegram_chat_id ? 'text-blue-300' : 'text-slate-400'
                    }
                  >
                    {v.telegram_chat_id ? 'Connected' : 'Not Set'}
                  </strong>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {/* =========== */}
      {/* =========== */}
      {/* =========== */}
      {/* =========== */}
      {/* =========== */}
      {/* =========== */}
      {/* =========== */}
      {/* =========== */}
      {/* =========== */}
      {/* =========== */}
      {/* نافذة تعديل القرية (Modal) */}
      {editingVillage ? (
        <div
          className='fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4'
          onClick={() => setEditingVillage(null)}
        >
          <form
            onSubmit={handleUpdateVillage}
            onClick={(e) => e.stopPropagation()}
            className='w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl glass-panel border border-white/15 shadow-2xl flex flex-col max-h-[92vh] sm:max-h-[88vh] overflow-hidden'
          >
            {/* Header ثابت */}
            <div className='flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10 bg-slate-900/60 shrink-0'>
              <div className='min-w-0'>
                <h2 className='text-sm sm:text-base font-extrabold text-white truncate'>
                  تعديل إعدادات: {editingVillage.name}
                </h2>
                <p className='text-[11px] text-slate-400'>
                  التسعير والاشتراك وربط الإشعارات
                </p>
              </div>
              <button
                type='button'
                onClick={() => setEditingVillage(null)}
                aria-label='إغلاق'
                className='w-8 h-8 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white text-sm font-bold flex items-center justify-center shrink-0 cursor-pointer transition-colors'
              >
                ✕
              </button>
            </div>

            {/* Body قابل للتمرير */}
            <div className='p-4 sm:p-6 space-y-4 overflow-y-auto text-xs'>
              {/* القسم 1: الأساسية والتسعير */}
              <div className='space-y-3'>
                <div className='text-[11px] font-bold text-sky-300/90'>
                  البيانات الأساسية والتسعير
                </div>

                <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
                  <div className='space-y-1'>
                    <label className='text-slate-300 font-bold'>
                      اسم القرية
                    </label>
                    <input
                      type='text'
                      value={editingVillage.name}
                      onChange={(e) =>
                        setEditingVillage({
                          ...editingVillage,
                          name: e.target.value,
                        })
                      }
                      className='w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-400/20 focus:border-sky-400/60 focus:outline-none text-white text-sm transition-colors'
                    />
                  </div>

                  <div className='space-y-1'>
                    <label className='text-slate-300 font-bold'>
                      حالة التشغيل
                    </label>
                    <select
                      value={editingVillage.is_active ? '1' : '0'}
                      onChange={(e) =>
                        setEditingVillage({
                          ...editingVillage,
                          is_active: e.target.value === '1',
                        })
                      }
                      className='w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-400/20 focus:border-sky-400/60 focus:outline-none text-white text-sm transition-colors'
                    >
                      <option value='1'>مفعّلة (Active)</option>
                      <option value='0'>متوقفة مؤقتاً (Paused)</option>
                    </select>
                  </div>

                  <div className='space-y-1'>
                    <label className='text-slate-300 font-bold'>
                      الحد الأدنى للأجرة (ج)
                    </label>
                    <input
                      type='number'
                      value={editingVillage.min_fare_egp}
                      onChange={(e) =>
                        setEditingVillage({
                          ...editingVillage,
                          min_fare_egp: Number(e.target.value),
                        })
                      }
                      className='w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-400/20 focus:border-sky-400/60 focus:outline-none text-white text-sm tabular-nums transition-colors'
                    />
                  </div>

                  <div className='space-y-1'>
                    <label className='text-slate-300 font-bold'>
                      الحد الأقصى للأجرة (ج)
                    </label>
                    <input
                      type='number'
                      value={editingVillage.max_fare_egp}
                      onChange={(e) =>
                        setEditingVillage({
                          ...editingVillage,
                          max_fare_egp: Number(e.target.value),
                        })
                      }
                      className='w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-400/20 focus:border-sky-400/60 focus:outline-none text-white text-sm tabular-nums transition-colors'
                    />
                  </div>

                  <div className='space-y-1'>
                    <label className='text-slate-300 font-bold'>
                      نظام التسعير
                    </label>
                    <select
                      value={editingVillage.pricing_mode}
                      onChange={(e) =>
                        setEditingVillage({
                          ...editingVillage,
                          pricing_mode: e.target.value as 'auto' | 'manual',
                        })
                      }
                      className='w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-400/20 focus:border-sky-400/60 focus:outline-none text-white text-sm transition-colors'
                    >
                      <option value='auto'>تلقائي (متوسط آخر 20 رحلة)</option>
                      <option value='manual'>يدوي (سعر يحدده الأدمن)</option>
                    </select>
                  </div>

                  <div className='space-y-1'>
                    <label className='text-slate-300 font-bold'>
                      السعر اليدوي الاسترشادي (ج)
                    </label>
                    <input
                      type='number'
                      value={editingVillage.manual_base_fare_egp}
                      onChange={(e) =>
                        setEditingVillage({
                          ...editingVillage,
                          manual_base_fare_egp: Number(e.target.value),
                        })
                      }
                      className='w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-400/20 focus:border-sky-400/60 focus:outline-none text-white text-sm tabular-nums transition-colors'
                    />
                  </div>
                </div>
              </div>

              {/* القسم 2: الاشتراك */}
              <div className='space-y-3 pt-3 border-t border-white/10'>
                <div className='text-[11px] font-bold text-amber-300/90'>
                  اشتراك السائقين
                </div>

                <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
                  <div className='space-y-1'>
                    <label className='text-slate-300 font-bold'>
                      وضع الاشتراك للسائقين
                    </label>
                    <select
                      value={editingVillage.subscription_enforced ? '1' : '0'}
                      onChange={(e) =>
                        setEditingVillage({
                          ...editingVillage,
                          subscription_enforced: e.target.value === '1',
                        })
                      }
                      className='w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-400/20 focus:border-sky-400/60 focus:outline-none text-white text-sm transition-colors'
                    >
                      <option value='0'>فترة إطلاق مجانية (Free Launch)</option>
                      <option value='1'>تفعيل الاشتراك المدفوع</option>
                    </select>
                  </div>

                  <div className='space-y-1'>
                    <label className='text-slate-300 font-bold'>
                      قيمة اشتراك السائق (ج)
                    </label>
                    <input
                      type='number'
                      value={editingVillage.monthly_driver_fee_egp}
                      onChange={(e) =>
                        setEditingVillage({
                          ...editingVillage,
                          monthly_driver_fee_egp: Number(e.target.value),
                        })
                      }
                      className='w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-400/20 focus:border-sky-400/60 focus:outline-none text-white text-sm tabular-nums transition-colors'
                    />
                  </div>
                </div>
              </div>

              {/* القسم 3: تيليجرام والمعالم */}
              <div className='space-y-3 pt-3 border-t border-white/10'>
                <div className='text-[11px] font-bold text-purple-300/90'>
                  ربط تيليجرام والمعالم
                </div>

                <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
                  <div className='space-y-1'>
                    <label className='text-slate-300 font-bold'>
                      Telegram Chat ID
                    </label>
                    <input
                      type='text'
                      dir='ltr'
                      value={editingVillage.telegram_chat_id || ''}
                      onChange={(e) =>
                        setEditingVillage({
                          ...editingVillage,
                          telegram_chat_id: e.target.value,
                        })
                      }
                      className='w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-400/20 focus:border-sky-400/60 focus:outline-none text-white text-sm text-left font-mono transition-colors'
                    />
                  </div>

                  <div className='space-y-1'>
                    <label className='text-slate-300 font-bold'>
                      Telegram Group Link
                    </label>
                    <input
                      type='url'
                      dir='ltr'
                      placeholder='https://t.me/+...'
                      value={editingVillage.telegram_group_url || ''}
                      onChange={(e) =>
                        setEditingVillage({
                          ...editingVillage,
                          telegram_group_url: e.target.value,
                        })
                      }
                      className='w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-400/20 focus:border-sky-400/60 focus:outline-none text-white text-sm text-left transition-colors'
                    />
                  </div>

                  <div className='space-y-1 sm:col-span-2'>
                    <label className='text-slate-300 font-bold'>
                      معالم القرية السريعة
                    </label>
                    <input
                      type='text'
                      defaultValue={formatLandmarksForInput(
                        editingVillage.landmarks_json,
                      )}
                      onChange={(e) =>
                        setEditingVillage({
                          ...editingVillage,
                          landmarks_json: parseLandmarksInput(e.target.value),
                        })
                      }
                      className='w-full px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-400/20 focus:border-sky-400/60 focus:outline-none text-white text-sm transition-colors'
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Footer ثابت */}
            <div className='flex items-center justify-end gap-2 px-4 sm:px-6 py-3.5 border-t border-white/10 bg-slate-900/60 shrink-0'>
              <button
                type='button'
                onClick={() => setEditingVillage(null)}
                className='px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold cursor-pointer transition-colors'
              >
                Cancel
              </button>
              <button
                type='submit'
                disabled={saving}
                className='px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition-colors'
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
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
  );
}
