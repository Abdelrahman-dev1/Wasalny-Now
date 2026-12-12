import { createClient } from "@supabase/supabase-js";

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceKey) {
    throw new Error("Missing Supabase environment variables for Telegram service");
  }

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getAppBaseUrl(): string {
  const explicit =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL.trim()}` : "");

  return explicit.replace(/\/+$/, "");
}

function cleanText(value: unknown, fallback = "—"): string {
  const str = String(value || "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/📍/g, "")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return str || fallback;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface NotifyCustomerRideAcceptedParams {
  rideId: string;
  driverName?: string | null;
  driverPhone?: string | null;
  vehicleType?: string | null;
}

export async function notifyCustomerRideAccepted(
  params: NotifyCustomerRideAcceptedParams,
): Promise<{ ok: boolean; skipped?: boolean; reason?: string }> {
  const { rideId, driverName, driverPhone, vehicleType } = params;

  if (!rideId) {
    return { ok: false, reason: "missing_ride_id" };
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) {
    return { ok: false, skipped: true, reason: "missing_bot_token" };
  }

  const supabase = getAdminSupabase();

  // 1. جلب بيانات الرحلة والتأكد من عدم إرسال إشعار القبول مسبقاً
  const { data: ride, error: rideErr } = await supabase
    .from("rides")
    .select(
      "id, customer_id, tracking_code, pickup_address, dropoff_address, scheduled_for, security_code, customer_tg_accepted_sent_at",
    )
    .eq("id", rideId)
    .maybeSingle();

  if (rideErr || !ride) {
    return { ok: false, reason: "ride_not_found" };
  }

  if (ride.customer_tg_accepted_sent_at) {
    return { ok: true, skipped: true, reason: "already_sent" };
  }

  if (!ride.customer_id) {
    return { ok: false, skipped: true, reason: "missing_customer_id" };
  }

  // 2. جلب بيانات العميل والتأكد أنه ربط تليجرام
  const { data: customer, error: customerErr } = await supabase
    .from("profiles")
    .select("id, full_name, telegram_chat_id")
    .eq("id", ride.customer_id)
    .maybeSingle();

  if (customerErr || !customer?.telegram_chat_id) {
    return { ok: false, skipped: true, reason: "customer_not_linked" };
  }

  // 3. قفل إرسال مبدئي لمنع إرسال الرسالة مرتين في نفس اللحظة (Race Condition Guard)
  const sentTimestamp = new Date().toISOString();
  const { data: lockedRide, error: lockErr } = await supabase
    .from("rides")
    .update({ customer_tg_accepted_sent_at: sentTimestamp })
    .eq("id", ride.id)
    .is("customer_tg_accepted_sent_at", null)
    .select("id")
    .maybeSingle();

  if (lockErr || !lockedRide) {
    return { ok: true, skipped: true, reason: "already_locked_or_sent" };
  }

  // 4. تجهيز رسالة القبول المختصرة والواضحة
  const baseUrl = getAppBaseUrl();
  const orderUrl = baseUrl ? `${baseUrl}/orders/${ride.id}` : "";
  const pickupClean = cleanText(ride.pickup_address, "نقطة البداية");
  const dropoffClean = cleanText(ride.dropoff_address, "نقطة النهاية");
  const codeClean = ride.tracking_code ? String(ride.tracking_code) : "—";
  const driverClean = driverName ? cleanText(driverName, "سائق معتمد") : "";
  const vehicleClean = vehicleType ? cleanText(vehicleType, "") : "";
  const phoneClean = driverPhone ? String(driverPhone).trim() : "";

  const lines: string[] = [
    "🚖 <b>تم قبول طلبك على Wasalny-Now!</b>",
    "",
    `• <b>كود الرحلة:</b> <code>${escapeHtml(codeClean)}</code>`,
    `• <b>من:</b> ${escapeHtml(pickupClean)}`,
    `• <b>إلى:</b> ${escapeHtml(dropoffClean)}`,
  ];

  if (driverClean) {
    lines.push(
      `• <b>السائق:</b> ${escapeHtml(driverClean)}${vehicleClean ? ` (${escapeHtml(vehicleClean)})` : ""}`,
    );
  }

  if (phoneClean) {
    lines.push(`• <b>هاتف السائق:</b> <code>${escapeHtml(phoneClean)}</code>`);
  }

  if (ride.scheduled_for) {
    const formattedDate = new Date(String(ride.scheduled_for)).toLocaleString(
      "ar-EG",
      {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      },
    );
    lines.push(`• <b>موعد الحجز المسبق:</b> ${escapeHtml(formattedDate)}`);
  }

  if (ride.security_code) {
    lines.push(
      `• <b>كود الأمان (4 أرقام):</b> <code>${escapeHtml(String(ride.security_code))}</code> — احتفظ به وأعطه للسائق عند إنهاء الرحلة.`,
    );
  } else {
    lines.push(
      "• <b>كود الأمان:</b> احتفظ بكود الأمان المكون من 4 أرقام في صفحة الرحلة وأعطه للسائق عند إنهاء الرحلة.",
    );
  }

  if (orderUrl) {
    lines.push("", `🔗 <a href="${escapeHtml(orderUrl)}">فتح صفحة متابعة الرحلة</a>`);
  }

  const messageText = lines.join("\n");

  const tgRes = await fetch(
    `https://api.telegram.org/bot${botToken}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: customer.telegram_chat_id,
        text: messageText,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    },
  );

  if (!tgRes.ok) {
    // فك القفل لو تليجرام رجع خطأ عشان نقدر نحاول تاني لاحقاً
    await supabase
      .from("rides")
      .update({ customer_tg_accepted_sent_at: null })
      .eq("id", ride.id)
      .eq("customer_tg_accepted_sent_at", sentTimestamp);

    return { ok: false, reason: "telegram_api_failed" };
  }

  return { ok: true };
}

export async function notifyCustomerRideReminder(
  rideId: string,
): Promise<{ ok: boolean; skipped?: boolean; reason?: string }> {
  if (!rideId) {
    return { ok: false, reason: "missing_ride_id" };
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) {
    return { ok: false, skipped: true, reason: "missing_bot_token" };
  }

  const supabase = getAdminSupabase();

  // 1. جلب بيانات الرحلة وفحص شروط التذكير الذكي
  const { data: ride, error: rideErr } = await supabase
    .from("rides")
    .select(
      "id, customer_id, status, tracking_code, pickup_address, dropoff_address, scheduled_for, customer_tg_reminder_sent_at",
    )
    .eq("id", rideId)
    .maybeSingle();

  if (rideErr || !ride) {
    return { ok: false, reason: "ride_not_found" };
  }

  if (ride.customer_tg_reminder_sent_at) {
    return { ok: true, skipped: true, reason: "already_sent" };
  }

  if (!ride.scheduled_for) {
    return { ok: true, skipped: true, reason: "not_scheduled" };
  }

  const activeStatuses = new Set(["open", "accepted"]);
  if (!activeStatuses.has(String(ride.status || ""))) {
    return { ok: true, skipped: true, reason: "ride_not_active" };
  }

  if (!ride.customer_id) {
    return { ok: false, skipped: true, reason: "missing_customer_id" };
  }

  // التحقق من أن الموعد ضمن نافذة التذكير (خلال 60 دقيقة قادمة وحتى +15 دقيقة سماح)
  const scheduledMs = new Date(String(ride.scheduled_for)).getTime();
  if (Number.isNaN(scheduledMs)) {
    return { ok: true, skipped: true, reason: "invalid_schedule" };
  }

  const nowMs = Date.now();
  const minutesUntilRide = (scheduledMs - nowMs) / (1000 * 60);

  if (minutesUntilRide > 60 || minutesUntilRide < -15) {
    return { ok: true, skipped: true, reason: "outside_reminder_window" };
  }

  // 2. جلب بيانات العميل والتأكد من ربط تليجرام
  const { data: customer, error: customerErr } = await supabase
    .from("profiles")
    .select("id, telegram_chat_id")
    .eq("id", ride.customer_id)
    .maybeSingle();

  if (customerErr || !customer?.telegram_chat_id) {
    return { ok: true, skipped: true, reason: "customer_not_linked" };
  }

  // 3. قفل ذري لمنع تكرار التذكير
  const reminderTimestamp = new Date().toISOString();
  const { data: lockedRide, error: lockErr } = await supabase
    .from("rides")
    .update({ customer_tg_reminder_sent_at: reminderTimestamp })
    .eq("id", ride.id)
    .is("customer_tg_reminder_sent_at", null)
    .select("id")
    .maybeSingle();

  if (lockErr || !lockedRide) {
    return { ok: true, skipped: true, reason: "already_locked_or_sent" };
  }

  // 4. تجهيز رسالة التذكير المختصرة
  const baseUrl = getAppBaseUrl();
  const orderUrl = baseUrl ? `${baseUrl}/orders/${ride.id}` : "";
  const pickupClean = cleanText(ride.pickup_address, "نقطة البداية");
  const dropoffClean = cleanText(ride.dropoff_address, "نقطة النهاية");
  const codeClean = ride.tracking_code ? String(ride.tracking_code) : "—";
  const formattedTime = new Date(scheduledMs).toLocaleString("ar-EG", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

  const lines: string[] = [
    "⏰ <b>تذكير بموعد رحلتك المجدولة على Wasalny-Now</b>",
    "",
    `• <b>الموعد:</b> ${escapeHtml(formattedTime)}`,
    `• <b>كود الرحلة:</b> <code>${escapeHtml(codeClean)}</code>`,
    `• <b>من:</b> ${escapeHtml(pickupClean)}`,
    `• <b>إلى:</b> ${escapeHtml(dropoffClean)}`,
  ];

  if (orderUrl) {
    lines.push("", `🔗 <a href="${escapeHtml(orderUrl)}">فتح صفحة متابعة الرحلة</a>`);
  }

  const tgRes = await fetch(
    `https://api.telegram.org/bot${botToken}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: customer.telegram_chat_id,
        text: lines.join("\n"),
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    },
  );

  if (!tgRes.ok) {
    await supabase
      .from("rides")
      .update({ customer_tg_reminder_sent_at: null })
      .eq("id", ride.id)
      .eq("customer_tg_reminder_sent_at", reminderTimestamp);

    return { ok: false, reason: "telegram_api_failed" };
  }

  return { ok: true };
}
