// app/api/ads-reminder/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';

type AdSubRow = {
  id: string;
  merchant_name: string;
  store_name: string;
  phone: string;
  whatsapp_phone: string | null;
  location_type: string;
  address_details: string | null;
  plan_tier: string;
  duration_type: string;
  duration_days: number;
  starts_at: string;
  ends_at: string;
  subscription_status: string;
  total_amount: string | number;
  paid_amount: string | number;
  remaining_amount: string | number | null;
  payment_due_date: string | null;
  reminder_note: string | null;
  reminder_at: string | null;
  admin_notes: string | null;
};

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

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeEgyptWhatsAppUrl(rawPhone?: string | null): string | null {
  if (!rawPhone) return null;
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return null;

  let normalized = digits;
  if (normalized.startsWith('00')) {
    normalized = normalized.slice(2);
  }
  if (normalized.startsWith('01') && normalized.length === 11) {
    normalized = `20${normalized.slice(1)}`;
  } else if (normalized.startsWith('1') && normalized.length === 10) {
    normalized = `20${normalized}`;
  }

  return normalized.length >= 10 ? `https://wa.me/${normalized}` : null;
}

function resolveAdsAdminUrl(): string {
  const explicit = process.env.ADS_ADMIN_URL?.trim();
  if (explicit) return explicit;

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    'https://wasalny-now.vercel.app';

  return `${baseUrl.replace(/\/+$/, '')}/admin/ads`;
}

function formatCairoDate(value: string | null | undefined): string {
  if (!value) return 'غير محدد';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'غير محدد';
  return date.toLocaleDateString('ar-EG', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatStatusBadge(status: string): string {
  switch (status) {
    case 'active':
      return '🟢 نشط';
    case 'expired':
      return '🔴 منتهي';
    case 'paused':
      return '⏸️ متوقف';
    default:
      return `⚙️ ${escapeHtml(status)}`;
  }
}

function formatLocationSummary(sub: AdSubRow): string {
  if (sub.location_type === 'online') {
    return '🌐 أونلاين';
  }
  const address = sub.address_details?.trim();
  return address ? `📍 ${escapeHtml(address)}` : '📍 عنوان داخل القرية';
}

function formatMoney(value: unknown): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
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
    const adsAdminUrl = resolveAdsAdminUrl();

    const { data: dueSubs, error: fetchError } = await supabase
      .from('ad_merchants_subs')
      .select(
        [
          'id',
          'merchant_name',
          'store_name',
          'phone',
          'whatsapp_phone',
          'location_type',
          'address_details',
          'plan_tier',
          'duration_type',
          'duration_days',
          'starts_at',
          'ends_at',
          'subscription_status',
          'total_amount',
          'paid_amount',
          'remaining_amount',
          'payment_due_date',
          'reminder_note',
          'reminder_at',
          'admin_notes',
        ].join(', '),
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

    const rows = (dueSubs ?? []) as unknown as AdSubRow[];
    if (rows.length === 0) {
      return NextResponse.json({ ok: true, processed: 0, message: 'No due reminders' });
    }

    let sentCount = 0;
    let failedCount = 0;

    for (const sub of rows) {
      const total = Number(sub.total_amount || 0);
      const paid = Number(sub.paid_amount || 0);
      const remaining = Math.max(
        0,
        Number(sub.remaining_amount ?? total - paid),
      );

      const planTier = String(sub.plan_tier || '').toUpperCase();
      const contactPhone = (sub.whatsapp_phone || sub.phone || '').trim();
      const waUrl = normalizeEgyptWhatsAppUrl(contactPhone);
      const endDateFormatted = formatCairoDate(sub.ends_at);
      const dueDateFormatted = sub.payment_due_date
        ? formatCairoDate(sub.payment_due_date)
        : null;

      const lines: string[] = [
        '🔔 <b>تذكير اشتراك إعلان</b> · <i>وصلني ناو</i>',
        '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄',
        `  ├ 👤 <b>التاجر:</b> ${escapeHtml(sub.merchant_name)}`,
        `  ├ 🏪 <b>المحل:</b> ${escapeHtml(sub.store_name)}`,
        `  ├ 📞 <b>الهاتف:</b> <code>${escapeHtml(sub.phone)}</code>`,
        `  ├ 📌 <b>الحالة:</b> ${formatStatusBadge(sub.subscription_status)}`,
        `  ├ 📦 <b>الباقة:</b> <b>${escapeHtml(planTier || 'STANDARD')}</b> <i>(${Number(sub.duration_days || 0)} يوم)</i>`,
        `  ├ ${formatLocationSummary(sub)}`,
        `  ├ 🗓️ <b>الانتهاء:</b> <b>${escapeHtml(endDateFormatted)}</b>`,
        `  ├ 💳 <b>الإجمالي / المدفوع:</b> ${escapeHtml(formatMoney(total))} / ${escapeHtml(formatMoney(paid))} ج`,
        `  └ 💵 <b>المتبقي عليه:</b> <b>${escapeHtml(formatMoney(remaining))} ج</b>`,
      ];

      if (dueDateFormatted) {
        lines.push(`⏳ <b>موعد استحقاق الدفع:</b> <b>${escapeHtml(dueDateFormatted)}</b>`);
      }

      if (sub.reminder_note?.trim()) {
        lines.push(`📝 <b>ملاحظة التذكير:</b> <i>${escapeHtml(sub.reminder_note.trim())}</i>`);
      }

      if (sub.admin_notes?.trim()) {
        lines.push(`🗂️ <b>ملاحظات الأدمن:</b> <i>${escapeHtml(sub.admin_notes.trim())}</i>`);
      }

      lines.push(
        '┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄',
        `📣 <a href="${escapeHtml(adsAdminUrl)}">فتح صفحة إدارة الإعلانات</a>`,
        waUrl ? `💬 <a href="${escapeHtml(waUrl)}">مراسلة التاجر على واتساب</a>` : null,
        '❓ <b>اسأله:</b> نجدد نفس العرض، ولا نعدل الصور/المنتج، ولا نوقف الإعلان؟',
      );

      const messageText = lines.filter(Boolean).join('\n');

      const inlineKeyboard: Array<Array<{ text: string; url: string }>> = [];
      if (waUrl) {
        inlineKeyboard.push([{ text: '💬 واتساب التاجر', url: waUrl }]);
      }
      inlineKeyboard.push([{ text: '📣 صفحة الإعلانات', url: adsAdminUrl }]);

      try {
        const tgRes = await fetch(
          `https://api.telegram.org/bot${botToken}/sendMessage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: chatId,
              text: messageText,
              parse_mode: 'HTML',
              disable_web_page_preview: true,
              reply_markup: { inline_keyboard: inlineKeyboard },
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
            updated_at: sentAtIso,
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
      processed: rows.length,
      sent: sentCount,
      failed: failedCount,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected error';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
