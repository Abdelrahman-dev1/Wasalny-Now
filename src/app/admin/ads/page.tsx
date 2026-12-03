'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Megaphone, Plus, Power, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface AdRow {
  id: string;
  placement:
    | 'waiting_card'
    | 'village_sponsor'
    | 'voucher_sponsor'
    | 'driver_perk'
    | 'b2b_store';
  title: string;
  body_text: string;
  cta_label: string;
  is_active: boolean;
  created_at: string;
}

export default function AdminAdsPage() {
  const [ads, setAds] = useState<AdRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [placement, setPlacement] =
    useState<AdRow['placement']>('waiting_card');
  const [saving, setSaving] = useState(false);

  async function loadAds() {
    setLoading(true);
    const supabase = createClient();
    const { data } = await supabase
      .from('ads')
      .select('*')
      .order('created_at', { ascending: false });
    setAds((data as AdRow[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    loadAds();
  }, []);

  async function handleCreateAd(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!title.trim() || !bodyText.trim()) return;
    setSaving(true);
    const supabase = createClient();
    await supabase.from('ads').insert({
      placement,
      title: title.trim(),
      body_text: bodyText.trim(),
      cta_label: 'Details',
      is_active: true,
    });
    setSaving(false);
    setTitle('');
    setBodyText('');
    loadAds();
  }

  async function toggleAd(ad: AdRow) {
    const supabase = createClient();
    await supabase
      .from('ads')
      .update({ is_active: !ad.is_active })
      .eq('id', ad.id);
    loadAds();
  }

  async function deleteAd(id: string) {
    const supabase = createClient();
    await supabase.from('ads').delete().eq('id', id);
    loadAds();
  }

  return (
    <div className='space-y-6'>
      <div>
        <h1 className='text-2xl font-extrabold text-white'>Ads & Sponsors</h1>
        <p className='text-xs sm:text-sm text-slate-300'>
          إدارة إعلانات القرية، رعاة القسائم، مزايا السائقين، واشتراكات المتاجر
        </p>
      </div>

      <form
        onSubmit={handleCreateAd}
        className='rounded-2xl glass-panel p-5 space-y-4 border-purple-400/25'
      >
        <h2 className='text-base font-extrabold text-white'>
          إضافة إعلان أو راعٍ محلي
        </h2>
        <div className='grid grid-cols-1 sm:grid-cols-3 gap-3'>
          <input
            type='text'
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder='عنوان الإعلان / المتجر'
            className='px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm'
          />

          <select
            value={placement}
            onChange={(e) => setPlacement(e.target.value as AdRow['placement'])}
            className='px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm'
          >
            <option value='waiting_card'>كارت الانتظار للعميل</option>
            <option value='village_sponsor'>راعي القرية</option>
            <option value='voucher_sponsor'>راعي القسائم</option>
            <option value='driver_perk'>مزايا وخدمات السائقين</option>
            <option value='b2b_store'>متجر شريك (B2B)</option>
          </select>

          <input
            type='text'
            required
            value={bodyText}
            onChange={(e) => setBodyText(e.target.value)}
            placeholder='نص العرض أو الإعلان'
            className='px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm'
          />
        </div>
        <div className='flex justify-end'>
          <button
            type='submit'
            disabled={saving}
            className='px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer'
          >
            <Plus className='w-4 h-4' />
            <span>Add Ad</span>
          </button>
        </div>
      </form>

      {loading ? (
        <div className='rounded-2xl glass-panel p-8 text-center text-slate-300 text-sm'>
          Loading Ads...
        </div>
      ) : ads.length === 0 ? (
        <div className='rounded-2xl glass-panel p-8 text-center text-slate-300 text-sm'>
          لا توجد إعلانات مسجلة حالياً.
        </div>
      ) : (
        <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
          {ads.map((ad) => (
            <div key={ad.id} className='rounded-2xl glass-panel p-5 space-y-3'>
              <div className='flex items-start justify-between gap-2'>
                <div className='space-y-1'>
                  <div className='flex items-center gap-2'>
                    <Megaphone className='w-4 h-4 text-blue-400' />
                    <h3 className='text-base font-extrabold text-white'>
                      {ad.title}
                    </h3>
                  </div>
                  <p className='text-xs text-slate-300'>{ad.body_text}</p>
                </div>

                <span
                  dir='ltr'
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    ad.is_active
                      ? 'bg-emerald-500/20 text-emerald-200'
                      : 'bg-slate-500/20 text-slate-300'
                  }`}
                >
                  {ad.is_active ? 'ACTIVE' : 'PAUSED'}
                </span>
              </div>

              <div className='flex justify-end gap-2 pt-2 border-t border-slate-400/15'>
                <button
                  type='button'
                  onClick={() => toggleAd(ad)}
                  className='px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer'
                >
                  <Power className='w-3.5 h-3.5' />
                  <span>{ad.is_active ? 'Pause' : 'Activate'}</span>
                </button>
                <button
                  type='button'
                  onClick={() => deleteAd(ad.id)}
                  className='px-3 py-1.5 rounded-xl bg-rose-600/25 hover:bg-rose-600/40 text-xs font-bold text-rose-200 inline-flex items-center gap-1 cursor-pointer'
                >
                  <Trash2 className='w-3.5 h-3.5' />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
