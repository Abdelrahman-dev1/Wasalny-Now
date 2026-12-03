'use client';

import { useEffect, useState } from 'react';
import { Gift, CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface CompletionRewardsBoxProps {
  userId: string;
  villageId: string;
}

interface RewardRuleItem {
  id: string;
  title: string;
  reward_value_egp: number;
  required_rides_count: number;
  fraud_protection_enabled: boolean;
}

interface IssuedVoucher {
  id: string;
  code: string;
  discount_egp: number;
  status: string;
}

export default function CompletionRewardsBox({
  userId,
  villageId,
}: CompletionRewardsBoxProps) {
  const [validRidesCount, setValidRidesCount] = useState(0);
  const [activeRules, setActiveRules] = useState<RewardRuleItem[]>([]);
  const [myVouchers, setMyVouchers] = useState<IssuedVoucher[]>([]);
  const [claimingRuleId, setClaimingRuleId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadRewardsStatus() {
    const supabase = createClient();

    const [ridesRes, rulesRes, vouchersRes] = await Promise.all([
      supabase
        .from('rides')
        .select('id, completed_at, created_at')
        .eq('customer_id', userId)
        .eq('status', 'completed')
        .order('completed_at', { ascending: true }),
      supabase
        .from('rewards_rules')
        .select(
          'id, title, reward_value_egp, required_rides_count, fraud_protection_enabled',
        )
        .eq('is_active', true)
        .or(`village_id.eq.${villageId},village_id.is.null`),
      supabase
        .from('customer_vouchers')
        .select('id, code, discount_egp, status')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
    ]);

    const completedRows = ridesRes.data || [];
    let counted = 0;
    let lastTimeMs = 0;

    for (const r of completedRows) {
      const ts = new Date(r.completed_at || r.created_at).getTime();
      if (lastTimeMs === 0 || ts - lastTimeMs >= 3 * 60 * 1000) {
        counted += 1;
        lastTimeMs = ts;
      }
    }

    setValidRidesCount(counted);
    setActiveRules((rulesRes.data as RewardRuleItem[]) || []);
    setMyVouchers((vouchersRes.data as IssuedVoucher[]) || []);
  }

  useEffect(() => {
    loadRewardsStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, villageId]);

  async function handleClaimVoucher(rule: RewardRuleItem) {
    if (validRidesCount < rule.required_rides_count) return;
    setClaimingRuleId(rule.id);
    setNotice(null);

    const supabase = createClient();
    const randomCode = `WN-${Math.floor(1000 + Math.random() * 9000)}`;

    const { error } = await supabase.from('customer_vouchers').insert({
      user_id: userId,
      reward_rule_id: rule.id,
      code: randomCode,
      discount_egp: rule.reward_value_egp,
      status: 'active',
    });

    setClaimingRuleId(null);
    if (!error) {
      setNotice(
        `تم إصدار قسيمتك (${randomCode}) بقيمة ${rule.reward_value_egp} جنيه.`,
      );
      loadRewardsStatus();
    }
  }

  if (activeRules.length === 0 && myVouchers.length === 0) return null;

  return (
    <div className='rounded-2xl glass-panel p-5 border-emerald-400/25 space-y-4'>
      <div className='flex items-center justify-between gap-2'>
        <h3 className='text-sm font-extrabold text-white flex items-center gap-2'>
          <Gift className='w-4 h-4 text-emerald-400' />
          <span>المكافآت والقسائم الفعّالة</span>
        </h3>
        <span className='text-xs font-bold text-blue-300'>
          رحلاتك المعتمدة: {validRidesCount}
        </span>
      </div>

      {notice ? (
        <div className='p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs flex items-center gap-2'>
          <CheckCircle2 className='w-4 h-4 shrink-0' />
          <span>{notice}</span>
        </div>
      ) : null}

      {activeRules.map((rule) => {
        const progressPct = Math.min(
          100,
          Math.round(
            (validRidesCount / Math.max(1, rule.required_rides_count)) * 100,
          ),
        );
        const eligible = validRidesCount >= rule.required_rides_count;

        return (
          <div
            key={rule.id}
            className='p-3.5 rounded-xl bg-slate-900/60 border border-slate-400/15 space-y-2 text-xs'
          >
            <div className='flex items-center justify-between gap-2'>
              <span className='font-bold text-white'>{rule.title}</span>
              <span className='text-emerald-300 font-extrabold'>
                {rule.reward_value_egp} ج
              </span>
            </div>

            <div className='w-full h-2 rounded-full bg-slate-800 overflow-hidden'>
              <div
                className='h-full bg-gradient-to-r from-purple-500 to-emerald-400 transition-all'
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className='flex items-center justify-between gap-2'>
              <span className='text-slate-300'>
                التقدم: {Math.min(validRidesCount, rule.required_rides_count)} /{' '}
                {rule.required_rides_count} رحلة
              </span>

              {eligible ? (
                <button
                  type='button'
                  disabled={claimingRuleId === rule.id}
                  onClick={() => handleClaimVoucher(rule)}
                  className='px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer'
                >
                  {claimingRuleId === rule.id ? 'Issuing...' : 'Claim Voucher'}
                </button>
              ) : null}
            </div>
          </div>
        );
      })}

      {myVouchers.length > 0 ? (
        <div className='space-y-2 pt-2 border-t border-slate-400/15'>
          <p className='text-xs font-bold text-amber-300'>قسائمك المصدرة:</p>
          <div className='flex flex-wrap gap-2'>
            {myVouchers.map((v) => (
              <span
                key={v.id}
                dir='ltr'
                className='px-3 py-1 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs font-extrabold'
              >
                {v.code} • -{v.discount_egp} EGP ({v.status})
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
