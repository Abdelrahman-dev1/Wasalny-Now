import { createClient } from "@supabase/supabase-js";

export type DriverTgEventType =
  | "pre_expiry"
  | "on_expiry"
  | "post_expiry"
  | "partial_due"
  | "auto_deactivated"
  | "daily_digest"
  | "weekly_digest"
  | "audit_alert"
  | "test";

export interface DriverTgSettings {
  id: string;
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

export interface DriverTgRecipient {
  id: string;
  label: string;
  role_note: string | null;
  chat_id: string | null;
  telegram_username: string | null;
  is_active: boolean;
  link_mode: "manual" | "bot_start";
  connect_token: string | null;
  connect_expires_at: string | null;
  linked_at: string | null;
  village_scope: "all" | "selected";
  allowed_village_ids: string[];
  notify_pre_expiry: boolean;
  notify_expired: boolean;
  notify_partial: boolean;
  notify_digests: boolean;
  notify_audit: boolean;
}

interface DriverCandidateRow {
  id: string;
  village_id: string;
  approval_status: string;
  subscription_active: boolean;
  subscription_fee: number | string | null;
  subscription_plan_days: number | null;
  subscription_expires_at: string | null;
  admin_note: string | null;
  tg_reminder_muted?: boolean | null;
  tg_reminder_snooze_until?: string | null;
  profiles?: { full_name?: string | null; phone?: string | null } | Array<{ full_name?: string | null; phone?: string | null }> | null;
  villages?: { name?: string | null } | Array<{ name?: string | null }> | null;
}

export function getDriverSubAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getCairoHourAndDay(now = new Date()): { hour: number; dayOfWeek: number; dateKey: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    weekday: "short",
    hour12: false,
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = Number(map.hour ?? 0);
  const dateKey = `${map.year}-${map.month}-${map.day}`;
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const dayOfWeek = weekdayMap[map.weekday ?? "Sun"] ?? 0;

  return { hour, dayOfWeek, dateKey };
}

export function isInQuietHours(settings: DriverTgSettings, hour: number): boolean {
  if (!settings.quiet_hours_enabled) return false;
  const start = settings.quiet_start_hour;
  const end = settings.quiet_end_hour;
  if (start === end) return true;
  if (start < end) return hour >= start && hour < end;
  return hour >= start || hour < end;
}

function normalizePhoneForWa(phone?: string | null): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("20")) return digits;
  if (digits.startsWith("0")) return `20${digits.slice(1)}`;
  return digits;
}

function buildDriverInlineKeyboard(driverId: string, phone?: string | null, driverName?: string) {
  const rows: Array<Array<{ text: string; url?: string; callback_data?: string }>> = [];


  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");




  const row1: Array<{ text: string; url?: string; callback_data?: string }> = [];
  const waPhone = normalizePhoneForWa(phone);
  if (waPhone) {
    const msg = encodeURIComponent(
      `مرحبًا كابتن ${driverName || ""}، نذكّرك بموعد تجديد اشتراكك الشهري على وصلني ناو.`,
    );
    row1.push({ text: "💬 واتساب", url: `https://wa.me/${waPhone}?text=${msg}` });
  }
  if (baseUrl) {
    row1.push({ text: "📂 ملف السائق", url: `${baseUrl}/admin/drivers?driver=${driverId}` });
  }
  if (row1.length > 0) rows.push(row1);

  rows.push([
    { text: "⏸ إيقاف تنشيط", callback_data: `dsub_deact:${driverId}` },
    { text: "⏳ تأجيل يومين", callback_data: `dsub_snooze2:${driverId}` },
    { text: "✅ تجديد 30 يوم", callback_data: `dsub_renew30:${driverId}` },
  ]);

  return { inline_keyboard: rows };
}

export async function sendDriverSubTelegramMessage(params: {
  chatId: string;
  text: string;
  replyMarkup?: Record<string, unknown>;
}): Promise<{ ok: boolean; error?: string }> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) {
    return { ok: false, error: "TELEGRAM_BOT_TOKEN is missing" };
  }

  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: params.chatId,
      text: params.text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      ...(params.replyMarkup ? { reply_markup: params.replyMarkup } : {}),
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "Telegram API error");
    return { ok: false, error: `${res.status}: ${errText.slice(0, 300)}` };
  }

  return { ok: true };
}

function recipientAllowsEvent(
  recipient: DriverTgRecipient,
  eventType: DriverTgEventType,
  villageId?: string | null,
): boolean {
  if (!recipient.is_active || !recipient.chat_id) return false;

  if (villageId && recipient.village_scope === "selected") {
    if (!recipient.allowed_village_ids?.includes(villageId)) {
      return false;
    }
  }

  if (eventType === "pre_expiry") return recipient.notify_pre_expiry;
  if (eventType === "on_expiry" || eventType === "post_expiry" || eventType === "auto_deactivated") {
    return recipient.notify_expired;
  }
  if (eventType === "partial_due") return recipient.notify_partial;
  if (eventType === "daily_digest" || eventType === "weekly_digest") return recipient.notify_digests;
  if (eventType === "audit_alert") return recipient.notify_audit;
  return true;
}

async function sendAndLogDedupe(params: {
  supabase: ReturnType<typeof getDriverSubAdminSupabase>;
  dedupeKey: string;
  eventType: DriverTgEventType;
  driverId: string | null;
  recipient: DriverTgRecipient;
  text: string;
  replyMarkup?: Record<string, unknown>;
  dryRun?: boolean;
}): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const { supabase, dedupeKey, eventType, driverId, recipient, text, replyMarkup, dryRun } = params;
  const chatId = recipient.chat_id!;

  if (dryRun) {
    return { ok: true, skipped: true };
  }

  // محاولة حجز dedupe_key قبل الإرسال لمنع التكرار
  const { data: inserted, error: insertErr } = await supabase
    .from("driver_tg_notification_logs")
    .insert({
      dedupe_key: dedupeKey,
      event_type: eventType,
      driver_id: driverId,
      recipient_id: recipient.id,
      chat_id: chatId,
      payload_preview: text.replace(/<[^>]+>/g, "").slice(0, 240),
      status: "pending",
    })
    .select("id")
    .maybeSingle();

  if (insertErr) {
    if (insertErr.code === "23505") {
      return { ok: true, skipped: true };
    }
    return { ok: false, error: insertErr.message };
  }

  const sent = await sendDriverSubTelegramMessage({ chatId, text, replyMarkup });

  await supabase
    .from("driver_tg_notification_logs")
    .update({
      status: sent.ok ? "sent" : "failed",
      error_message: sent.ok ? null : sent.error || "Failed",
      sent_at: sent.ok ? new Date().toISOString() : null,
    })
    .eq("id", inserted?.id);

  await supabase
    .from("driver_tg_recipients")
    .update({
      last_error: sent.ok ? null : sent.error || "Failed",
      updated_at: new Date().toISOString(),
    })
    .eq("id", recipient.id);

  return { ok: sent.ok, error: sent.error };
}

export async function sendDriverSubAuditAlert(params: {
  actionLabel: string;
  driverId: string;
  driverName: string;
  actorName?: string;
  details: string;
}) {
  try {
    const supabase = getDriverSubAdminSupabase();
    const { data: settings } = await supabase
      .from("driver_tg_reminder_settings")
      .select("*")
      .limit(1)
      .maybeSingle();

    if (!settings?.enabled || !settings?.audit_alerts_enabled) return;
// ===
// ===
// ===
// ===
// ===
// ===
    const { data: recipients } = await supabase
      .from("driver_tg_recipients")
      .select("*")
      .eq("is_active", true);

    const appBaseUrl = (
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.APP_URL ||
      "https://wasalny-now.vercel.app"
    ).replace(/\/$/, "");

    const timeStr = new Date().toLocaleString("ar-EG", {
      timeZone: "Africa/Cairo",
      dateStyle: "short",
      timeStyle: "short",
    });

    const text =
      `🛡️ <b>تنبيه إداري — اشتراكات السائقين</b>\n` +
      `━━━━━━━━━━━━━━\n` +
      `⚙️ الإجراء: <b>${params.actionLabel}</b>\n` +
      `👤 السائق: <b>${params.driverName}</b>\n` +
      `👮 بواسطة: <b>${params.actorName || "أدمن"}</b>\n` +
      `🕒 الوقت: ${timeStr}\n` +
      `━━━━━━━━━━━━━━\n` +
      `📝 التفاصيل:\n${params.details}\n\n` +
      `🔗 <a href="${appBaseUrl}/admin">فتح لوحة الأدمن للمراجعة</a>`;
    const stamp = new Date().toISOString().slice(0, 16);
    for (const rec of (recipients ?? []) as DriverTgRecipient[]) {
      if (!recipientAllowsEvent(rec, "audit_alert")) continue;
      const dedupeKey = `audit:${params.driverId}:${rec.id}:${stamp}:${params.actionLabel}`;
      await sendAndLogDedupe({
        supabase,
        dedupeKey,
        eventType: "audit_alert",
        driverId: params.driverId,
        recipient: rec,
        text,
      });
    }
  } catch (err) {
    console.error("sendDriverSubAuditAlert error:", err);
  }
}
// ===
// ===
// ===
// ===
// ===
// ===
// ===
// ===
// ===
// ===
export async function runDriverSubscriptionRemindersCron(options?: {
  dryRun?: boolean;
  force?: boolean;
  previewDriverId?: string;
}) {
  const supabase = getDriverSubAdminSupabase();
  const now = new Date();
  const cairo = getCairoHourAndDay(now);

  const { data: settingsRow, error: setErr } = await supabase
    .from("driver_tg_reminder_settings")
    .select("*")
    .limit(1)
    .maybeSingle();

  if (setErr || !settingsRow) {
    return { ok: false, error: "Settings not found" };
  }

  const settings = settingsRow as DriverTgSettings;
  if (!settings.enabled && !options?.force) {
    return { ok: true, skipped: true, reason: "Reminders disabled" };
  }

  if (!options?.dryRun && !options?.force) {
    if (isInQuietHours(settings, cairo.hour)) {
      return { ok: true, skipped: true, reason: "Quiet hours active" };
    }
    if (cairo.hour !== settings.send_hour_local) {
      return {
        ok: true,
        skipped: true,
        reason: `Waiting for local hour ${settings.send_hour_local} (current: ${cairo.hour})`,
      };
    }
  }

  const { data: recipientsData } = await supabase
    .from("driver_tg_recipients")
    .select("*")
    .eq("is_active", true);

  const recipients = ((recipientsData ?? []) as DriverTgRecipient[]).filter((r) => Boolean(r.chat_id));
// =====================
// =====================
// =====================
// =====================
// =====================
// =====================
// =====================
  let driversQuery = supabase
    .from("drivers")
    .select(
      "id, user_id, village_id, approval_status, subscription_active, subscription_fee, subscription_plan_days, subscription_expires_at, admin_note, tg_reminder_muted, tg_reminder_snooze_until, villages(name)",
    )
    .eq("approval_status", "approved")
    .not("subscription_expires_at", "is", null);
// ===========
// ===========
// ===========
// ===========
  if (options?.previewDriverId) {
    driversQuery = driversQuery.eq("id", options.previewDriverId);
  }

  const { data: driversData, error: drvErr } = await driversQuery;
  if (drvErr) {
    return { ok: false, error: drvErr.message };
  }

  const rawDrivers = (driversData || []) as any[];
  const userIds = Array.from(
    new Set(rawDrivers.map((d) => d.user_id).filter(Boolean)),
  );

  const profileMap = new Map<
    string,
    { full_name?: string | null; phone?: string | null }
  >();

  if (userIds.length > 0) {
    const { data: profilesData } = await supabase
      .from("profiles")
      .select("id, full_name, phone")
      .in("id", userIds);

    for (const p of profilesData || []) {
      profileMap.set(p.id, { full_name: p.full_name, phone: p.phone });
    }
  }

  for (const d of rawDrivers) {
    d.profiles = profileMap.get(d.user_id) || null;
  }
// ===
// ===
// ===
// ===
// ===
  const { data: paymentsData } = await supabase
    .from("driver_subscription_payments")
    .select("driver_id, amount_egp");

  const paidByDriver = new Map<string, number>();
  for (const p of paymentsData ?? []) {
    const prev = paidByDriver.get(p.driver_id) ?? 0;
    paidByDriver.set(p.driver_id, prev + Number(p.amount_egp || 0));
  }

  const previews: Array<{ driverId: string; eventType: DriverTgEventType; message: string }> = [];


  const digestItems: Array<{
    driver: DriverCandidateRow;
    driverName: string;
    villageName: string;
    phone: string;
    eventType: DriverTgEventType;
    fee: number;
    paid: number;
    remaining: number;
    expiresAtStr: string;
    adminNote: string;
    daysLeft: number;
    daysOverdue: number;
  }> = [];
  let sentCount = 0;
  let skippedCount = 0;
  let failedCount = 0;



  for (const raw of (driversData ?? []) as DriverCandidateRow[]) {
    if (raw.tg_reminder_muted && !options?.dryRun) continue;
    if (raw.tg_reminder_snooze_until && !options?.dryRun) {
      if (new Date(raw.tg_reminder_snooze_until).getTime() > now.getTime()) continue;
    }

    const expiresAt = raw.subscription_expires_at ? new Date(raw.subscription_expires_at) : null;
    if (!expiresAt || Number.isNaN(expiresAt.getTime())) continue;

    const diffMs = expiresAt.getTime() - now.getTime();
    const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    const daysOverdue = Math.floor(-diffMs / (1000 * 60 * 60 * 24));

    const profileObj = Array.isArray(raw.profiles) ? raw.profiles[0] : raw.profiles;
    const villageObj = Array.isArray(raw.villages) ? raw.villages[0] : raw.villages;
    const driverName = profileObj?.full_name || "سائق";
    const phone = profileObj?.phone || "";
    const villageName = villageObj?.name || "غير محدد";

    const fee = Number(raw.subscription_fee || 0);
    const paid = paidByDriver.get(raw.id) ?? 0;
    const remaining = Math.max(0, fee - paid);

    let eventType: DriverTgEventType | null = null;

    // إيقاف تلقائي اختياري بعد مهلة السماح
    if (
      settings.auto_deactivate_enabled &&
      raw.subscription_active &&
      daysOverdue >= settings.grace_days_after_expiry &&
      !options?.dryRun
    ) {
      await supabase
        .from("drivers")
        .update({ subscription_active: false, is_available: false })
        .eq("id", raw.id);
      eventType = "auto_deactivated";
    } else if (
      settings.send_pre_expiry &&
      raw.subscription_active &&
      daysLeft > 0 &&
      daysLeft <= settings.pre_expiry_days
    ) {
      eventType =
        settings.notify_partial_payment && remaining > 0 ? "partial_due" : "pre_expiry";
    } else if (settings.send_on_expiry && raw.subscription_active && daysLeft === 0) {
      eventType = "on_expiry";
    } else if (
      settings.send_post_expiry &&
      daysOverdue >= settings.post_expiry_days
    ) {
      eventType = "post_expiry";
    }

    if (!eventType && !options?.dryRun) continue;
    const activeEvent: DriverTgEventType = eventType ?? "pre_expiry";
// ================
// ================
// ================
// ================
// ================
    const appBaseUrl = (
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.APP_URL ||
      "https://wasalny-now.vercel.app"
    ).replace(/\/$/, "");

    const cleanPhone = (phone || "").replace(/[^\d+]/g, "");
    const waPhone = cleanPhone.startsWith("0") ? `2${cleanPhone}` : cleanPhone;
    const phoneLine = phone
      ? `📞 الهاتف: <a href="tel:${cleanPhone}">${phone}</a> | <a href="https://wa.me/${waPhone}">واتساب</a>`
      : `📞 الهاتف: —`;

    const statusBadge =
      activeEvent === "auto_deactivated"
        ? "🛑 <b>تم الإيقاف التلقائي بعد انتهاء مهلة السماح</b>"
        : activeEvent === "post_expiry"
          ? `⚠️ <b>اشتراك منتهي منذ ${daysOverdue} يوم</b>`
          : activeEvent === "on_expiry"
            ? "⏰ <b>ينتهي الاشتراك اليوم</b>"
            : activeEvent === "partial_due"
              ? `💳 <b>قرب الانتهاء + سداد جزئي (متبقي ${remaining} ج.م)</b>`
              : `🔔 <b>قرب انتهاء الاشتراك (متبقي ${daysLeft} يوم)</b>`;

    const timeNote =
      daysOverdue > 0
        ? `متأخر منذ ${daysOverdue} يوم`
        : daysLeft === 0
          ? "ينتهي اليوم"
          : `متبقي ${daysLeft} يوم`;

    const expiresAtStr = expiresAt.toLocaleDateString("ar-EG");

    const message =
      `${statusBadge}\n` +
      `━━━━━━━━━━━━━━\n` +
      `👤 السائق: <b>${driverName}</b>\n` +
      `📍 القرية: ${villageName}\n` +
      `⏱ الحالة الزمنية: <b>${timeNote}</b>\n` +
      `${phoneLine}\n` +
      `━━━━━━━━━━━━━━\n` +
      `💰 قيمة الاشتراك: <b>${fee} ج.م</b>\n` +
      `💵 المدفوع: <b>${paid} ج.م</b>\n` +
      `🧾 المتبقي: <b>${remaining} ج.م</b>\n` +
      `📅 تاريخ الانتهاء: <b>${expiresAtStr}</b>` +
      (raw.admin_note ? `\n📝 ملاحظة: ${raw.admin_note}` : "") +
      `\n\n🔗 <a href="${appBaseUrl}/admin">فتح لوحة الأدمن للمراجعة</a>`;

    if (options?.dryRun) {
      previews.push({ driverId: raw.id, eventType: activeEvent, message });
      continue;
    }

    digestItems.push({
      driver: raw,
      driverName,
      villageName,
      phone,
      eventType: activeEvent,
      fee,
      paid,
      remaining,
      expiresAtStr,
      adminNote: raw.admin_note || "",
      daysLeft,
      daysOverdue,
    });
// ===
    // if (!settings.daily_digest) {
      const keyboard = buildDriverInlineKeyboard(raw.id, phone, driverName);
      const cycleKey = `${cairo.dateKey}:${raw.subscription_expires_at}`;
      for (const rec of recipients) {
        if (!recipientAllowsEvent(rec, activeEvent, raw.village_id)) continue;
        const res = await sendAndLogDedupe({
          supabase,
          dedupeKey: `drv:${activeEvent}:${raw.id}:${rec.id}:${cycleKey}`,
          eventType: activeEvent,
          driverId: raw.id,
          recipient: rec,
          text: message,
          replyMarkup: keyboard,
        });
        if (res.skipped) skippedCount++;
        else if (res.ok) sentCount++;
        else failedCount++;
      }
    // }
  }
// ===
// ===
// ===
// ===
// ===
// ===
// ===
// ===
// ===
// ===
  // الملخص اليومي (Daily Digest)
  if (!options?.dryRun && settings.daily_digest && digestItems.length > 0) {
    const appBaseUrl = (
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.APP_URL ||
      "https://wasalny-now.vercel.app"
    ).replace(/\/$/, "");

    const eventLabels: Partial<Record<DriverTgEventType, string>> = {
      pre_expiry: "🔔 قرب الانتهاء",
      partial_due: "💳 سداد جزئي (متبقي فلوس)",
      on_expiry: "⏰ ينتهي اليوم",
      post_expiry: "⚠️ اشتراك منتهي",
      auto_deactivated: "🛑 تم الإيقاف التلقائي",
    };

    const totalRemaining = digestItems.reduce((sum, item) => sum + item.remaining, 0);

    const blocks = digestItems.slice(0, 20).map((item, idx) => {
      const statusText = eventLabels[item.eventType] || item.eventType;
      const timeText =
        item.daysOverdue > 0
          ? `متأخر منذ ${item.daysOverdue} يوم`
          : item.daysLeft === 0
            ? "ينتهي اليوم"
            : `متبقي ${item.daysLeft} يوم`;
      const cleanPhone = item.phone.replace(/[^\d+]/g, "");
      const waPhone = cleanPhone.startsWith("0") ? `2${cleanPhone}` : cleanPhone;
      const phoneLine = item.phone
        ? `📞 الهاتف: <a href="tel:${cleanPhone}">${item.phone}</a> | <a href="https://wa.me/${waPhone}">واتساب</a>`
        : `📞 الهاتف: —`;

      return (
        `<b>${idx + 1}) ${item.driverName}</b>\n` +
        `📍 القرية: ${item.villageName}\n` +
        `📌 الحالة: ${statusText} (${timeText})\n` +
        `${phoneLine}\n` +
        `💰 الاشتراك: ${item.fee} ج.م | المدفوع: ${item.paid} ج.م | المتبقي: <b>${item.remaining} ج.م</b>\n` +
        `📅 الانتهاء: ${item.expiresAtStr}` +
        (item.adminNote ? `\n📝 ملاحظة: ${item.adminNote}` : "")
      );
    });

    const moreCount = digestItems.length > 20 ? `\n\n➕ يوجد ${digestItems.length - 20} حالات أخرى في لوحة الأدمن.` : "";

    const digestText =
      `📋 <b>ملخص اشتراكات السائقين اليومي</b>\n` +
      `🗓 التاريخ: <b>${cairo.dateKey}</b>\n` +
      `👥 إجمالي الحالات: <b>${digestItems.length}</b>\n` +
      `💵 إجمالي المتبقي: <b>${totalRemaining} ج.م</b>\n` +
      `━━━━━━━━━━━━━━\n\n` +
      blocks.join("\n\n━━━━━━━━━━━━━━\n\n") +
      moreCount +
      `\n\n🔗 <a href="${appBaseUrl}/admin">فتح لوحة الأدمن للمراجعة</a>`;

    for (const rec of recipients) {
      if (!recipientAllowsEvent(rec, "daily_digest")) continue;
      const res = await sendAndLogDedupe({
        supabase,
        dedupeKey: `digest:daily:${cairo.dateKey}:${rec.id}`,
        eventType: "daily_digest",
        driverId: null,
        recipient: rec,
        text: digestText,
      });
      if (res.skipped) skippedCount++;
      else if (res.ok) sentCount++;
      else failedCount++;
    }
  }
// =
// =
// =
// =
// =
// =
  // التقرير الأسبوعي (Weekly Digest)
  if (
    !options?.dryRun &&
    settings.weekly_digest &&
    cairo.dayOfWeek === settings.weekly_digest_day
  ) {
    const appBaseUrl = (
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.APP_URL ||
      "https://wasalny-now.vercel.app"
    ).replace(/\/$/, "");

    const allDrivers = (driversData ?? []) as DriverCandidateRow[];
    const totalDrivers = allDrivers.length;
    const inactiveCount = allDrivers.filter((d) => !d.subscription_active).length;
    const activeCount = totalDrivers - inactiveCount;

    const totalFee = allDrivers.reduce((s, d) => s + Number(d.subscription_fee || 0), 0);
    const totalPaid = Array.from(paidByDriver.values()).reduce((s, v) => s + v, 0);
    const totalRemaining = Math.max(0, totalFee - totalPaid);
    const collectionRate = totalFee > 0 ? Math.round((totalPaid / totalFee) * 100) : 0;

    const weeklyText =
      `📊 <b>التقرير الأسبوعي لاشتراكات السائقين</b>\n` +
      `🗓 التاريخ: <b>${cairo.dateKey}</b>\n` +
      `━━━━━━━━━━━━━━\n` +
      `👥 إجمالي السائقين المعتمدين: <b>${totalDrivers}</b>\n` +
      `✅ النشطون حاليًا: <b>${activeCount}</b>\n` +
      `⛔ غير النشطين: <b>${inactiveCount}</b>\n` +
      `⚠️ حالات مستحقة للمراجعة اليوم: <b>${digestItems.length}</b>\n` +
      `━━━━━━━━━━━━━━\n` +
      `💰 إجمالي قيمة الاشتراكات: <b>${totalFee} ج.م</b>\n` +
      `💵 إجمالي المحصّل: <b>${totalPaid} ج.م</b>\n` +
      `🧾 إجمالي المتبقي: <b>${totalRemaining} ج.م</b>\n` +
      `📈 نسبة التحصيل: <b>${collectionRate}%</b>\n\n` +
      `🔗 <a href="${appBaseUrl}/admin">فتح لوحة الأدمن للمراجعة</a>`;

    for (const rec of recipients) {
      if (!recipientAllowsEvent(rec, "weekly_digest")) continue;
      const res = await sendAndLogDedupe({
        supabase,
        dedupeKey: `digest:weekly:${cairo.dateKey}:${rec.id}`,
        eventType: "weekly_digest",
        driverId: null,
        recipient: rec,
        text: weeklyText,
      });
      if (res.skipped) skippedCount++;
      else if (res.ok) sentCount++;
      else failedCount++;
    }
  }

  return {
    ok: true,
    dryRun: Boolean(options?.dryRun),
    cairoDate: cairo.dateKey,
    sentCount,
    skippedCount,
    failedCount,
    previews,
  };
  // ====
  // ====
  // ====
  // ====
  // ====
  // ====
  // ====
  // ====
  // ====
  // ====
  // ====
}
