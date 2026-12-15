// app/api/ads-reminder/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

function getServiceSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Missing Supabase URL or Service Role Key');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function isAuthorizedCronRequest(req: NextRequest): boolean {
  const secret = process.env.ADS_REMINDER_CRON_SECRET;
  if (!secret) return false;

  const authHeader = req.headers.get('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : null;
  const customHeader = req.headers.get('x-ads-cron-secret')?.trim();

  return bearerToken === secret || customHeader === secret;
}

export async function GET(req: NextRequest) {
  if (!isAuthorizedCronRequest(req)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const botToken = process.env.ADS_REMINDER_TELEGRAM_BOT_TOKEN;
  const chatId = process.env.ADS_REMINDER_TELEGRAM_CHAT_ID;

  if (!botToken || !chatId) {
    return NextResponse.json(
      { ok: false, error: 'Missing dedicated Ads Reminder Telegram bot env vars' },
      { status: 500 },
    );
  }

  try {
    const supabase = getServiceSupabase();
    const nowIso = new Date().toISOString();

    const { data: dueSubs, error: fetchError } = await supabase
      .from('ad_merchants_subs')
      .select(
        'id, merchant_name, store_name, phone, plan_tier, ends_at, total_amount, paid_amount, remaining_amount, reminder_note, reminder_at',
      )
      .eq('reminder_enabled', true)
      .eq('reminder_sent', false)
      .not('reminder_at', 'is', null)
      .lte('reminder_at', nowIso)
      .limit(25);

    if (fetchError) {
      return NextResponse.json(
        { ok: false, error: fetchError.message },
        { status: 500 },
      );
    }

    if (!dueSubs || dueSubs.length === 0) {
      return NextResponse.json({ ok: true, processed: 0, message: 'No due reminders' });
    }

    let sentCount = 0;
    let failedCount = 0;

    for (const sub of dueSubs) {
      const remaining = Math.max(
        0,
        Number(sub.remaining_amount ?? Number(sub.total_amount || 0) - Number(sub.paid_amount || 0)),
      );
      const endDateFormatted = sub.ends_at
        ? new Date(sub.ends_at).toLocaleDateString('ar-EG')
        : 'غير محدد';

      const messageText = [
        '🔔 *تذكير اشتراك إعلان — وصلني ناو*',
        `• *التاجر:* ${sub.merchant_name}`,
        `• *المحل:* ${sub.store_name}`,
        `• *الهاتف:* ${sub.phone}`,
        `• *الباقة:* ${String(sub.plan_tier || '').toUpperCase()}`,
        `• *تاريخ الانتهاء:* ${endDateFormatted}`,
        `• *المتبقي عليه:* ${remaining} ج`,
        sub.reminder_note ? `• *ملاحظة:* ${sub.reminder_note}` : null,
        '\nاسأله: نجدد نفس العرض، ولا نعدل الصور/المنتج، ولا نوقف الإعلان؟',
      ]
        .filter(Boolean)
        .join('\n');

      try {
        const tgRes = await fetch(
          `https://api.telegram.org/bot${botToken}/sendMessage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: chatId,
              text: messageText,
              parse_mode: 'Markdown',
            }),
          },
        );

        const tgJson = await tgRes.json().catch(() => ({}));
        if (!tgRes.ok || !tgJson?.ok) {
          throw new Error(tgJson?.description || `Telegram HTTP ${tgRes.status}`);
        }

        const sentAtIso = new Date().toISOString();

        await supabase
          .from('ad_merchants_subs')
          .update({
            reminder_sent: true,
            reminder_sent_at: sentAtIso,
          })
          .eq('id', sub.id);

        await supabase.from('ad_reminder_jobs').insert({
          subscription_id: sub.id,
          scheduled_for: sub.reminder_at || sentAtIso,
          status: 'sent',
          telegram_message_preview: messageText.slice(0, 400),
          sent_at: sentAtIso,
        });

        sentCount += 1;
      } catch (err: unknown) {
        failedCount += 1;
        const errMsg = err instanceof Error ? err.message : 'Telegram send failed';

        await supabase.from('ad_reminder_jobs').insert({
          subscription_id: sub.id,
          scheduled_for: sub.reminder_at || nowIso,
          status: 'failed',
          telegram_message_preview: messageText.slice(0, 400),
          error_message: errMsg.slice(0, 500),
        });
      }
    }

    return NextResponse.json({
      ok: true,
      processed: dueSubs.length,
      sent: sentCount,
      failed: failedCount,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
