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

const DEFAULT_APP_URL = "https://wasalny-now.vercel.app";

function getAppBaseUrl(): string {
  const explicit =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL.trim()}` : "") ||
    DEFAULT_APP_URL;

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

function formatCurrencyEgp(value: unknown): string {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return "";
  return `${num} جنيه`;
}

function formatRideType(value: unknown): string {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "passenger") return "ركاب";
  if (raw === "parcel") return "أمانات";
  if (raw === "home_orders") return "طلبات البيت";
  return raw ? cleanText(raw, "") : "";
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
    console.warn("[notify-accepted] missing_ride_id");
    return { ok: false, reason: "missing_ride_id" };
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) {
    console.warn("[notify-accepted] missing_bot_token");
    return { ok: false, skipped: true, reason: "missing_bot_token" };
  }

  const supabase = getAdminSupabase();

  // 1. جلب بيانات الرحلة بالكامل (لتفادي أي خطأ بسبب أسماء أعمدة اختيارية)
  const { data: ride, error: rideErr } = await supabase
    .from("rides")
    .select("*")
    .eq("id", rideId)
    .maybeSingle();

  if (rideErr || !ride) {
    console.error("[notify-accepted] ride lookup failed:", {
      rideId,
      rideErr,
    });
    return { ok: false, reason: "ride_not_found" };
  }

  const rideRow = ride as Record<string, unknown>;

  if (rideRow.customer_tg_accepted_sent_at) {
    console.log("[notify-accepted] already_sent:", {
      rideId,
      sentAt: rideRow.customer_tg_accepted_sent_at,
    });
    return { ok: true, skipped: true, reason: "already_sent" };
  }

  const customerId =
    typeof rideRow.customer_id === "string" ? rideRow.customer_id : null;
  if (!customerId) {
    console.warn("[notify-accepted] missing_customer_id:", { rideId });
    return { ok: false, skipped: true, reason: "missing_customer_id" };
  }

  // 2. جلب بيانات العميل والتأكد أنه ربط تليجرام
  const { data: customer, error: customerErr } = await supabase
    .from("profiles")
    .select("id, full_name, telegram_chat_id")
    .eq("id", customerId)
    .maybeSingle();

  if (customerErr || !customer?.telegram_chat_id) {
    console.warn("[notify-accepted] customer_not_linked:", {
      rideId,
      customerId,
      customerErr,
      hasChatId: Boolean(customer?.telegram_chat_id),
    });
    return { ok: false, skipped: true, reason: "customer_not_linked" };
  }

  // 3. جلب بيانات السائق تلقائياً من السيرفر إن لم تكن مرسلة من الواجهة
  let resolvedDriverName = driverName ? cleanText(driverName, "") : "";
  let resolvedDriverPhone = driverPhone ? String(driverPhone).trim() : "";
  let resolvedVehicleType = vehicleType ? cleanText(vehicleType, "") : "";

  const driverId =
    typeof rideRow.driver_id === "string" ? rideRow.driver_id : null;

  if (
    driverId &&
    (!resolvedDriverName || !resolvedDriverPhone || !resolvedVehicleType)
  ) {
    const { data: driverProfile } = await supabase
      .from("profiles")
      .select("full_name, phone, vehicle_type")
      .eq("id", driverId)
      .maybeSingle();

    if (driverProfile) {
      const dp = driverProfile as Record<string, unknown>;
      if (!resolvedDriverName && dp.full_name) {
        resolvedDriverName = cleanText(dp.full_name, "");
      }
      if (!resolvedDriverPhone && dp.phone) {
        resolvedDriverPhone = String(dp.phone).trim();
      }
      if (!resolvedVehicleType && dp.vehicle_type) {
        resolvedVehicleType = cleanText(dp.vehicle_type, "");
      }
    }
  }

  // 4. قفل إرسال مبدئي لمنع إرسال الرسالة مرتين في نفس اللحظة (Race Condition Guard)
  const sentTimestamp = new Date().toISOString();
  const { data: lockedRide, error: lockErr } = await supabase
    .from("rides")
    .update({ customer_tg_accepted_sent_at: sentTimestamp })
    .eq("id", String(rideRow.id))
    .is("customer_tg_accepted_sent_at", null)
    .select("id")
    .maybeSingle();

  if (lockErr || !lockedRide) {
    console.warn("[notify-accepted] already_locked_or_sent:", {
      rideId: String(rideRow.id),
      lockErr,
      lockedRide,
    });
    return { ok: true, skipped: true, reason: "already_locked_or_sent" };
  }

  // 5. تجهيز رسالة القبول المنظمة والرابط المباشر لصفحة الرحلة
  const baseUrl = getAppBaseUrl() || "http://localhost:3000";
  const orderUrl = `${baseUrl}/orders/${String(rideRow.id)}`;

  const pickupClean = cleanText(rideRow.pickup_address, "نقطة البداية");
  const dropoffClean = cleanText(rideRow.dropoff_address, "نقطة النهاية");
  const codeClean = rideRow.tracking_code ? String(rideRow.tracking_code) : "—";
  const rideTypeLabel = formatRideType(rideRow.ride_type);

  const priceLabel =
    formatCurrencyEgp(rideRow.final_price_egp) ||
    formatCurrencyEgp(rideRow.agreed_price_egp) ||
    formatCurrencyEgp(rideRow.offered_price_egp) ||
    formatCurrencyEgp(rideRow.estimated_price_egp);

  const notesClean = rideRow.notes ? cleanText(rideRow.notes, "") : "";
  const securityCode =
    typeof rideRow.security_code === "string" ||
      typeof rideRow.security_code === "number"
      ? String(rideRow.security_code).trim()
      : "";

  const lines: string[] = [
    "🚖 <b>تم قبول طلبك بنجاح</b> · <i>Wasalny-Now</i>",
    "┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄",
    `🆔 <b>كود الرحلة:</b> <code>${escapeHtml(codeClean)}</code>`,
    ...(rideTypeLabel
      ? [`📦 <b>نوع الطلب:</b> ${escapeHtml(rideTypeLabel)}`]
      : []),
    ...(priceLabel
      ? [`💵 <b>السعر المتفق عليه:</b> <b>${escapeHtml(priceLabel)}</b>`]
      : []),
    "",
    "🗺️ <b>تفاصيل المسار</b>",
    `  ├ 🟢 <b>من:</b> ${escapeHtml(pickupClean)}`,
    `  └ 🔴 <b>إلى:</b> ${escapeHtml(dropoffClean)}`,
    "┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄",
    // "⏳ <i>الكابتن في طريقه إليك الآن، تابع الحالة لحظة بلحظة.</i>",
    "⏳ <i>تم تأكيد السائق لطلبك، تابع التحديثات لحظة بلحظة.</i>",
  ];

  if (rideRow.scheduled_for) {
    const formattedDate = new Date(String(rideRow.scheduled_for)).toLocaleString(
      "ar-EG",
      {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      },
    );
    lines.push(`🗓️ <b>موعد الحجز المسبق:</b> ${escapeHtml(formattedDate)}`);
  }

  if (resolvedDriverName || resolvedVehicleType || resolvedDriverPhone) {
    lines.push("", "🧑‍✈️ <b>بيانات السائق</b>");
    if (resolvedDriverName) {
      lines.push(`• <b>الاسم:</b> ${escapeHtml(resolvedDriverName)}`);
    }
    if (resolvedVehicleType) {
      lines.push(`• <b>الوسيلة:</b> ${escapeHtml(resolvedVehicleType)}`);
    }
    if (resolvedDriverPhone) {
      lines.push(`• <b>الهاتف:</b> <code>${escapeHtml(resolvedDriverPhone)}</code>`);
    }
  }

  if (notesClean) {
    lines.push("", `📝 <b>ملاحظات:</b> ${escapeHtml(notesClean)}`);
  }

  lines.push("");
  if (securityCode) {
    lines.push(
      `🔐 <b>كود الأمان:</b> <code>${escapeHtml(securityCode)}</code> — سلمه للسائق عند إنهاء الرحلة.`,
    );
  } else {
    lines.push(
      "🔐 <b>كود الأمان:</b> راجع الكود المكون من 4 أرقام داخل صفحة الرحلة وأعطه للسائق عند الإنهاء.",
    );
  }

  lines.push(
    "",
    `🔗 <a href="${escapeHtml(orderUrl)}">فتح صفحة متابعة الرحلة الآن</a>`,
    // `<code>${escapeHtml(orderUrl)}</code>`,
  );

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
    const tgBody = await tgRes.text().catch(() => "");
    console.error("[notify-accepted] telegram sendMessage failed:", {
      rideId: String(rideRow.id),
      chatId: customer.telegram_chat_id,
      status: tgRes.status,
      body: tgBody,
    });

    const { error: unlockErr } = await supabase
      .from("rides")
      .update({ customer_tg_accepted_sent_at: null })
      .eq("id", String(rideRow.id))
      .eq("customer_tg_accepted_sent_at", sentTimestamp);

    if (unlockErr) {
      console.error("[notify-accepted] unlock failed:", {
        rideId: String(rideRow.id),
        unlockErr,
      });
    }

    return { ok: false, reason: "telegram_api_failed" };
  }

  console.log("[notify-accepted] sent successfully:", {
    rideId: String(rideRow.id),
    chatId: customer.telegram_chat_id,
  });

  return { ok: true };
}

export async function notifyCustomerRideReminder(
  rideId: string,
): Promise<{ ok: boolean; skipped?: boolean; reason?: string }> {
  if (!rideId) {
    console.warn("[notify-reminder] missing_ride_id");
    return { ok: false, reason: "missing_ride_id" };
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) {
    console.warn("[notify-reminder] missing_bot_token");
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
    console.error("[notify-reminder] ride lookup failed:", { rideId, rideErr });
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
    console.warn("[notify-reminder] customer_not_linked:", {
      rideId,
      customerId: ride.customer_id,
      customerErr,
    });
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
    console.warn("[notify-reminder] already_locked_or_sent:", {
      rideId: ride.id,
      lockErr,
      lockedRide,
    });
    return { ok: true, skipped: true, reason: "already_locked_or_sent" };
  }

  // 4. تجهيز رسالة التذكير المنظمة
  const baseUrl = getAppBaseUrl() || "http://localhost:3000";
  const orderUrl = `${baseUrl}/orders/${ride.id}`;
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
    "⏰ <b>تذكير بموعد رحلتك المجدولة</b> · <i>Wasalny-Now</i>",
    "┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄",
    `🗓️ <b>الموعد:</b> <b>${escapeHtml(formattedTime)}</b>`,
    `🆔 <b>كود الرحلة:</b> <code>${escapeHtml(codeClean)}</code>`,
    "",
    "🗺️ <b>تفاصيل المسار</b>",
    `  ├ 🟢 <b>من:</b> ${escapeHtml(pickupClean)}`,
    `  └ 🔴 <b>إلى:</b> ${escapeHtml(dropoffClean)}`,
    "┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄",
    `🚀 <a href="${escapeHtml(orderUrl)}">فتح صفحة متابعة الرحلة الآن</a>`,
    // `<code>${escapeHtml(orderUrl)}</code>`,
  ];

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
    const tgBody = await tgRes.text().catch(() => "");
    console.error("[notify-reminder] telegram sendMessage failed:", {
      rideId: ride.id,
      chatId: customer.telegram_chat_id,
      status: tgRes.status,
      body: tgBody,
    });

    const { error: unlockErr } = await supabase
      .from("rides")
      .update({ customer_tg_reminder_sent_at: null })
      .eq("id", ride.id)
      .eq("customer_tg_reminder_sent_at", reminderTimestamp);

    if (unlockErr) {
      console.error("[notify-reminder] unlock failed:", {
        rideId: ride.id,
        unlockErr,
      });
    }

    return { ok: false, reason: "telegram_api_failed" };
  }

  console.log("[notify-reminder] sent successfully:", {
    rideId: ride.id,
    chatId: customer.telegram_chat_id,
  });

  return { ok: true };
}
