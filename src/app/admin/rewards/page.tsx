'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Ticket, Plus, RefreshCw, Ban, Power, ShieldAlert } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface VillageLite {
  id: string;
  name: string;
}

interface RewardRuleRow {
  id: string;
  village_id: string | null;
  title: string;
  description: string;
  reward_type:
    | 'tenth_ride_voucher'
    | 'referral_bonus'
    | 'peak_hour_bonus'
    | 'first_ride_gift'
    | 'custom_promo';
  reward_value_egp: number;
  required_rides_count: number;
  is_active: boolean;
  fraud_protection_enabled: boolean;
  created_at: string;
}

const TOP_10_REWARD_TEMPLATES: Array<{
  title: string;
  description: string;
  reward_type: RewardRuleRow['reward_type'];
  reward_value_egp: number;
  required_rides_count: number;
}> = [
  {
    title: 'قسيمة الرحلة العاشرة الذكية',
    description:
      'خصم بقيمة ثابتة على المشوار العاشر بعد إتمام 10 رحلات معتمدة بفواصل زمنية منتظمة.',
    reward_type: 'tenth_ride_voucher',
    reward_value_egp: 15,
    required_rides_count: 10,
  },
  {
    title: 'هدية أول مشوار للعملاء الجدد',
    description: 'قسيمة ترحيبية لأول رحلة مكتملة لتشجيع التجربة الأولى.',
    reward_type: 'first_ride_gift',
    reward_value_egp: 10,
    required_rides_count: 1,
  },
  {
    title: 'مكافأة دعوة الجيران',
    description:
      'نقاط/قسيمة إضافية عند إتمام رحلة من قِبل جار تمت دعوته بحساب موثق.',
    reward_type: 'referral_bonus',
    reward_value_egp: 10,
    required_rides_count: 3,
  },
  {
    title: 'دعم مشاوير الذروة الصباحية',
    description:
      'مكافأة تحفيزية للمشاوير الصباحية المدرسية والعملية في أوقات الذروة.',
    reward_type: 'peak_hour_bonus',
    reward_value_egp: 10,
    required_rides_count: 5,
  },
  {
    title: 'قسيمة مشاوير العيادات والصيدليات',
    description: 'خصم ثابت على طلبات الأدوية والمشاوير الصحية داخل القرية.',
    reward_type: 'custom_promo',
    reward_value_egp: 15,
    required_rides_count: 6,
  },
  {
    title: 'مكافأة الالتزام الأسبوعي للسائق',
    description:
      'مكافأة اشتراك/رصيد للسائق الملتزم بإتمام عدد محدد من الرحلات بدون إلغاء.',
    reward_type: 'custom_promo',
    reward_value_egp: 30,
    required_rides_count: 25,
  },
  {
    title: 'قسيمة نهاية الأسبوع للعائلات',
    description: 'خصم على مشاوير الزيارات العائلية أيام الجمعة والسبت.',
    reward_type: 'custom_promo',
    reward_value_egp: 15,
    required_rides_count: 8,
  },
  {
    title: 'مكافأة الأمانات الموثقة',
    description:
      'قسيمة تشجيعية بعد إتمام 5 طلبات توصيل أمانات بنجاح بكود التسليم.',
    reward_type: 'custom_promo',
    reward_value_egp: 12,
    required_rides_count: 5,
  },
  {
    title: 'قسيمة العودة الموفرة من المركز',
    description:
      'خصم إضافي على مشاوير العودة المجمعة من المدينة/المركز إلى القرية.',
    reward_type: 'custom_promo',
    reward_value_egp: 15,
    required_rides_count: 4,
  },
  {
    title: 'مكافأة التقييم الإيجابي المستمر',
    description:
      'حافز إضافي للعملاء والسائقين ذوي التقييم المرتفع والالتزام المستمر.',
    reward_type: 'custom_promo',
    reward_value_egp: 20,
    required_rides_count: 15,
  },
];

export default function AdminRewardsPage() {
  const [rules, setRules] = useState<RewardRuleRow[]>([]);
  const [villages, setVillages] = useState<VillageLite[]>([]);
  const [selectedVillageId, setSelectedVillageId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);

  // نموذج مكافأة مخصصة
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [rewardValue, setRewardValue] = useState(15);
  const [requiredRides, setRequiredRides] = useState(10);
  const [saving, setSaving] = useState(false);

  async function loadRewardsData() {
    setLoading(true);
    const supabase = createClient();
    const [rulesRes, villagesRes] = await Promise.all([
      supabase
        .from('rewards_rules')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('villages')
        .select('id, name')
        .order('name', { ascending: true }),
    ]);

    setRules((rulesRes.data as RewardRuleRow[]) || []);
    setVillages((villagesRes.data as VillageLite[]) || []);
    setLoading(false);
  }

  useEffect(() => {
    loadRewardsData();
  }, []);

  async function addTemplateRule(
    tpl: (typeof TOP_10_REWARD_TEMPLATES)[number],
  ) {
    setSaving(true);
    const supabase = createClient();
    await supabase.from('rewards_rules').insert({
      village_id: selectedVillageId || null,
      title: tpl.title,
      description: tpl.description,
      reward_type: tpl.reward_type,
      reward_value_egp: tpl.reward_value_egp,
      required_rides_count: tpl.required_rides_count,
      is_active: true,
      fraud_protection_enabled: true,
    });
    setSaving(false);
    loadRewardsData();
  }

  async function handleCreateCustomRule(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!title.trim()) return;

    setSaving(true);
    const supabase = createClient();
    await supabase.from('rewards_rules').insert({
      village_id: selectedVillageId || null,
      title: title.trim(),
      description:
        description.trim() || 'مكافأة ترويجية قابلة للإدارة من لوحة الأدمن.',
      reward_type: 'custom_promo',
      reward_value_egp: Number(rewardValue) || 10,
      required_rides_count: Number(requiredRides) || 1,
      is_active: true,
      fraud_protection_enabled: true,
    });
    setSaving(false);
    setTitle('');
    setDescription('');
    setShowCustomForm(false);
    loadRewardsData();
  }

  async function toggleRuleActive(rule: RewardRuleRow) {
    const supabase = createClient();
    await supabase
      .from('rewards_rules')
      .update({
        is_active: !rule.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq('id', rule.id);
    loadRewardsData();
  }

  async function revokeRuleForFraud(rule: RewardRuleRow) {
    const supabase = createClient();
    await supabase
      .from('rewards_rules')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('id', rule.id);

    await supabase.from('audit_logs').insert({
      action_type: 'REWARD_CANCELLED_FRAUD',
      target_table: 'rewards_rules',
      target_id: rule.id,
      metadata_json: JSON.stringify({ title: rule.title }),
    });

    await supabase.from('rewards_rules').delete().eq('id', rule.id);
    loadRewardsData();
  }

  return (
    <div className='space-y-6'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div>
          <h1 className='text-2xl font-extrabold text-white'>
            Vouchers & Rewards
          </h1>
          <p className='text-xs sm:text-sm text-slate-300'>
            إضافة وتنويع المكافآت والقسائم، أو إيقافها وإلغائها فوراً عند رصد أي
            غش
          </p>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          <button
            type='button'
            onClick={loadRewardsData}
            className='px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer'
          >
            <RefreshCw className='w-3.5 h-3.5' />
            <span>Refresh</span>
          </button>

          <button
            type='button'
            onClick={() => setShowTemplates((prev) => !prev)}
            className='px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer'
          >
            Top 10 Templates
          </button>

          <button
            type='button'
            onClick={() => setShowCustomForm((prev) => !prev)}
            className='px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer'
          >
            <Plus className='w-4 h-4' />
            <span>Add Reward</span>
          </button>
        </div>
      </div>

      {/* اختيار القرية المستهدفة أو جعل المكافأة عامة */}
      <div className='rounded-2xl glass-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3'>
        <span className='text-xs font-bold text-slate-200'>
          نطاق تطبيق المكافأة الجديدة:
        </span>
        <select
          value={selectedVillageId}
          onChange={(e) => setSelectedVillageId(e.target.value)}
          className='px-3.5 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-xs sm:text-sm'
        >
          <option value=''>عام لكل القرى (All Villages)</option>
          {villages.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
      </div>

      {/* قوالب أشهر 10 مكافآت */}
      {showTemplates ? (
        <div className='rounded-2xl glass-panel p-5 border-blue-400/25 space-y-4'>
          <h2 className='text-base font-extrabold text-white'>
            أشهر 10 مكافآت وقسائم جذابة — اضغط تفعيل لإضافتها فوراً
          </h2>
          <div className='grid grid-cols-1 md:grid-cols-2 gap-3'>
            {TOP_10_REWARD_TEMPLATES.map((tpl, index) => (
              <div
                key={tpl.title}
                className='p-4 rounded-xl bg-slate-900/55 border border-slate-400/15 flex items-start justify-between gap-3'
              >
                <div className='space-y-1'>
                  <p className='text-sm font-bold text-white'>
                    {index + 1}. {tpl.title}
                  </p>
                  <p className='text-xs text-slate-300 leading-relaxed'>
                    {tpl.description}
                  </p>
                  <p className='text-xs font-bold text-emerald-300'>
                    القيمة: {tpl.reward_value_egp} ج • الشرط:{' '}
                    {tpl.required_rides_count} رحلة
                  </p>
                </div>

                <button
                  type='button'
                  disabled={saving}
                  onClick={() => addTemplateRule(tpl)}
                  className='px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0 cursor-pointer'
                >
                  Enable
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* فورم إضافة مكافأة مخصصة */}
      {showCustomForm ? (
        <form
          onSubmit={handleCreateCustomRule}
          className='rounded-2xl glass-panel p-5 border-purple-400/30 space-y-4'
        >
          <h2 className='text-base font-extrabold text-white'>
            إنشاء مكافأة / قسيمة جديدة
          </h2>
          <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3'>
            <input
              type='text'
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder='اسم المكافأة'
              className='px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm'
            />
            <input
              type='number'
              min={1}
              required
              value={rewardValue}
              onChange={(e) => setRewardValue(Number(e.target.value))}
              placeholder='قيمة القسيمة (ج)'
              className='px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm'
            />
            <input
              type='number'
              min={1}
              required
              value={requiredRides}
              onChange={(e) => setRequiredRides(Number(e.target.value))}
              placeholder='عدد الرحلات المطلوبة'
              className='px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm'
            />
            <input
              type='text'
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder='وصف مختصر للمكافأة'
              className='px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-400/20 text-white text-sm'
            />
          </div>
          <div className='flex justify-end gap-2'>
            <button
              type='button'
              onClick={() => setShowCustomForm(false)}
              className='px-4 py-2 rounded-xl bg-white/10 text-slate-200 text-xs font-bold cursor-pointer'
            >
              Cancel
            </button>
            <button
              type='submit'
              disabled={saving}
              className='px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer'
            >
              Save
            </button>
          </div>
        </form>
      ) : null}

      {/* قائمة المكافآت المفعلة والحالية */}
      {loading ? (
        <div className='rounded-2xl glass-panel p-8 text-center text-slate-300 text-sm'>
          Loading Rewards...
        </div>
      ) : rules.length === 0 ? (
        <div className='rounded-2xl glass-panel p-8 text-center text-slate-300 text-sm'>
          لا توجد مكافآت مضافة حالياً. افتح <strong>Top 10 Templates</strong> أو{' '}
          <strong>Add Reward</strong> للبدء.
        </div>
      ) : (
        <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
          {rules.map((rule) => (
            <div
              key={rule.id}
              className='rounded-2xl glass-panel p-5 space-y-3 border-slate-400/20'
            >
              <div className='flex items-start justify-between gap-2'>
                <div className='space-y-1'>
                  <div className='flex items-center gap-2'>
                    <Ticket className='w-4 h-4 text-emerald-400' />
                    <h3 className='text-base font-extrabold text-white'>
                      {rule.title}
                    </h3>
                  </div>
                  <p className='text-xs text-slate-300'>{rule.description}</p>
                  <p className='text-xs font-bold text-blue-300'>
                    القيمة: {rule.reward_value_egp} ج • بعد{' '}
                    {rule.required_rides_count} رحلة
                  </p>
                </div>

                <span
                  dir='ltr'
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    rule.is_active
                      ? 'bg-emerald-500/20 text-emerald-200'
                      : 'bg-amber-500/20 text-amber-200'
                  }`}
                >
                  {rule.is_active ? 'ACTIVE' : 'PAUSED'}
                </span>
              </div>

              <div className='flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-400/15'>
                <button
                  type='button'
                  onClick={() => toggleRuleActive(rule)}
                  className='px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer'
                >
                  <Power className='w-3.5 h-3.5 text-emerald-300' />
                  <span>{rule.is_active ? 'Pause' : 'Activate'}</span>
                </button>

                <button
                  type='button'
                  onClick={() => revokeRuleForFraud(rule)}
                  title='إلغاء نهائي عند الغش'
                  className='px-3 py-1.5 rounded-xl bg-rose-600/25 hover:bg-rose-600/40 border border-rose-400/35 text-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer'
                >
                  <Ban className='w-3.5 h-3.5' />
                  <span>Cancel (Fraud)</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className='p-3.5 rounded-xl bg-slate-900/50 border border-slate-400/15 text-xs text-slate-300 flex items-center gap-2'>
        <ShieldAlert className='w-4 h-4 text-amber-300 shrink-0' />
        <span>
          أي مكافأة يتم إلغاؤها بسبب الغش يُسجّل قرار إلغائها في سجل التدقيق
          (`Audit Log`) تلقائياً.
        </span>
      </div>
    </div>
  );
}
