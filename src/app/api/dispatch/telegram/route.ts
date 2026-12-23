import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function normalizeTelegramChatId(rawInput?: string | null): string | null {
  if (!rawInput) return null;
  let value = String(rawInput).trim();
  if (!value) return null;

  const hashMatch = value.match(/#(-?\d+)/);
  if (hashMatch?.[1]) {
    value = hashMatch[1];
  } else {
    const numMatch = value.match(/-?\d{6,}/);
    if (numMatch?.[0]) {
      value = numMatch[0];
    }
  }

  value = value.replace(/\s+/g, "");
  if (!/^-?\d+$/.test(value)) return null;

  if (value.startsWith("100") && value.length >= 12) {
    return `-${value}`;
  }

  if (!value.startsWith("-")) {
    return `-${value}`;
  }

  return value;
}

function getAlternateChatIdFormat(chatId: string): string | null {
  if (chatId.startsWith("-100")) {
    return `-${chatId.slice(4)}`;
  }
  if (chatId.startsWith("-")) {
    return `-100${chatId.slice(1)}`;
  }
  return null;
}

function formatScheduledEgyptTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return isoString;

    return new Intl.DateTimeFormat("ar-EG", {
      timeZone: "Africa/Cairo",
      weekday: "long",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date);
  } catch {
    return isoString;
  }
}

function extractPickupTextAndMap(rawPickup: string): {
  cleanPickup: string;
  mapUrl: string | null;
} {
  const text = String(rawPickup || "").trim();
  const urlMatch = text.match(/https?:\/\/\S+/i);
  const mapUrl = urlMatch ? urlMatch[0].trim() : null;

  const cleanPickup =
    text
      .replace(/https?:\/\/\S+/gi, "")
      .replace(/📍/g, "")
      .replace(/\|/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "غير محدد";

  return { cleanPickup, mapUrl };
}

function resolvePublicBaseUrl(request: Request): string {
  const reqOrigin = request.headers.get("origin") || "";
  const envSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "";

  if (reqOrigin.startsWith("https://") && !reqOrigin.includes("localhost")) {
    return reqOrigin.replace(/\/$/, "");
  }
  if (envSiteUrl.startsWith("https://")) {
    return envSiteUrl.replace(/\/$/, "");
  }
  return "https://wasalny-now.vercel.app";
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { rideId?: string };
    const rideId = body.rideId?.trim();

    if (!rideId) {
      return NextResponse.json(
        { ok: false, error: "Missing rideId" },
        { status: 400 },
      );
    }

    const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
    if (!botToken) {
      return NextResponse.json({
        ok: true,
        skipped: "TELEGRAM_BOT_TOKEN not set in env",
      });
    }

    const supabase = await createServerSupabase();
    const { data: ride, error } = await supabase
      .from("rides")
      .select(
        `
        id,
        village_id,
        tracking_code,
        ride_type,
        pickup_address,
        dropoff_address,
        offered_price_egp,
        round_trip_wait10,
        wait_minutes,
        change_note,
        beneficiary_name,
        beneficiary_phone,
        home_order_details,
        scheduled_for,
        villages:village_id ( name, telegram_chat_id )
      `,
      )
      .eq("id", rideId)
      .maybeSingle();

    if (error || !ride) {
      return NextResponse.json(
        { ok: false, error: "Ride not found" },
        { status: 404 },
      );
    }

    const villageObj = Array.isArray(ride.villages)
      ? ride.villages[0]
      : ride.villages;
    const rawDbChatId = villageObj?.telegram_chat_id ?? null;
    const chatId = normalizeTelegramChatId(rawDbChatId);
    const villageName = villageObj?.name || "القرية";

    if (!chatId) {
      return NextResponse.json({
        ok: true,
        skipped: "Village telegram_chat_id not configured or invalid",
      });
    }
// =======
// =======
// =======
// =======
// =======
// =======
// =======
    const safeBaseUrl = resolvePublicBaseUrl(request);
    // const rideUrl = `${safeBaseUrl}/orders/${ride.id}`;


    const baseUrl = (
      process.env.NEXT_PUBLIC_SITE_URL ||
      safeBaseUrl ||
      'https://wasalny-now.vercel.app'
    ).replace(/\/+$/, '');

    const rideUrl = `${baseUrl}/driver?rideId=${encodeURIComponent(String(ride.id))}`;




    const isScheduled = Boolean(ride.scheduled_for);
    const headerTitle = isScheduled
      ? `📅 <b>حجز مسبق جديد</b> · <i>قرية ${escapeHtml(villageName)}</i>`
      : `🚕 <b>طلب فوري جديد</b> · <i>قرية ${escapeHtml(villageName)}</i>`;

    const typeLabel =
      ride.ride_type === "home_orders"
        ? "🛒 طلبات البيت"
        : ride.ride_type === "parcel"
          ? "📦 أمانة"
          : "🧑 توصيل ركاب";

    const waitMins =
      Number(ride.wait_minutes) || (ride.round_trip_wait10 ? 10 : 0);
    const tripModeText = ride.round_trip_wait10
      ? `🔄 ذهاب وعودة${waitMins > 0 ? ` <i>(انتظار ${waitMins} د)</i>` : ""}`
      : "➡️ اتجاه واحد";
// ============
// ============
// ============
    const { cleanPickup, mapUrl } = extractPickupTextAndMap(
      ride.pickup_address || "",
    );

    const lines: string[] = [
      headerTitle,
      "┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄",
      `🆔 <b>الكود:</b> <code>${escapeHtml(ride.tracking_code)}</code>`,
      `📋 <b>النوع:</b> ${typeLabel} · ${tripModeText}`,
    ];

    if (ride.scheduled_for) {
      lines.push(
        `⏰ <b>موعد التحرك:</b> <b>${escapeHtml(formatScheduledEgyptTime(ride.scheduled_for))}</b>`,
      );
    }

    lines.push(
      "",
      "🗺️ <b>تفاصيل المسار</b>",
      `  ├ 🟢 <b>من:</b> ${escapeHtml(cleanPickup)}`,
      ...(mapUrl
        ? [`  │   └ <a href="${escapeHtml(mapUrl)}">📍 فتح موقع الانطلاق على الخريطة</a>`]
        : []),
      `  └ 🏁 <b>إلى:</b> ${escapeHtml(ride.dropoff_address || "")}`,
    );

    const cleanOrderDetails = String(ride.home_order_details || "").trim();
    if (
      (ride.ride_type === "home_orders" || ride.ride_type === "parcel") &&
      cleanOrderDetails
    ) {
      const detailsHeading =
        ride.ride_type === "home_orders"
          ? "🛒 <b>تفاصيل طلبات البيت:</b>"
          : "📦 <b>تفاصيل الأمانة:</b>";
      lines.push(
        "",
        detailsHeading,
        `<blockquote>${escapeHtml(cleanOrderDetails)}</blockquote>`,
      );
    }

    lines.push(
      "┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄",
      `💰 <b>السعر المقترح:</b> <b>${ride.offered_price_egp} جنيه</b>`,
    );

    if (
      ride.change_note &&
      ride.change_note !== "none" &&
      ride.change_note.trim() !== ""
    ) {
      const changeLabel =
        ride.change_note === "need_200"
          ? "مع العميل 200 جنيه (يحتاج فكة)"
          : ride.change_note === "need_100"
            ? "مع العميل 100 جنيه (يحتاج فكة)"
            : ride.change_note;
      lines.push(`💵 <b>الفكة:</b> ${escapeHtml(changeLabel)}`);
    }

    if (ride.beneficiary_name) {
      lines.push(
        `👤 <b>الطلب لشخص آخر:</b> ${escapeHtml(ride.beneficiary_name)}`,
      );
    }

    const messageText = lines.join("\n");

    const inlineKeyboard: Array<Array<{ text: string; url: string }>> = [
      [{ text: "🚀 فتح الطلب وقبوله أو التفاوض", url: rideUrl }],
    ];

    if (mapUrl) {
      inlineKeyboard.push([
        { text: "📍 فتح موقع العميل على الخريطة", url: mapUrl },
      ]);
    }
// ===========
// ===========
// ===========
// ===========
// ===========
// ===========
// ===========
// ===========
    const sendPayload = (targetChatId: string) =>
      fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: targetChatId,
          text: messageText,
          parse_mode: "HTML",
          disable_web_page_preview: true,
          reply_markup: {
            inline_keyboard: inlineKeyboard,
          },
        }),
      });

    const tgResponse = await sendPayload(chatId);

    if (!tgResponse.ok) {
      const tgErrText = await tgResponse.text().catch(() => "");
      let parsedErr: { parameters?: { migrate_to_chat_id?: number } } | null =
        null;
      try {
        parsedErr = JSON.parse(tgErrText);
      } catch {
        parsedErr = null;
      }

      const migratedChatId = normalizeTelegramChatId(
        parsedErr?.parameters?.migrate_to_chat_id
          ? String(parsedErr.parameters.migrate_to_chat_id)
          : null,
      );

      const fallbackChatId =
        migratedChatId || getAlternateChatIdFormat(chatId);

      if (fallbackChatId && fallbackChatId !== chatId) {
        const retryRes = await sendPayload(fallbackChatId);
        if (retryRes.ok) {
          if (ride.village_id) {
            await supabase
              .from("villages")
              .update({ telegram_chat_id: fallbackChatId })
              .eq("id", ride.village_id);
          }
          return NextResponse.json({
            ok: true,
            resolvedChatId: fallbackChatId,
          });
        }
      }

      console.error("Telegram API error:", tgResponse.status, tgErrText, {
        chatId,
        fallbackChatId,
        rideId: ride.id,
        villageName,
      });

      return NextResponse.json(
        {
          ok: false,
          error: "Telegram API rejected message",
          tgStatus: tgResponse.status,
          details: tgErrText,
        },
        { status: 502 },
      );
    }

    if (rawDbChatId?.trim() !== chatId && ride.village_id) {
      await supabase
        .from("villages")
        .update({ telegram_chat_id: chatId })
        .eq("id", ride.village_id);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Telegram dispatch error:", err);
    return NextResponse.json(
      { ok: false, error: "Internal dispatch error" },
      { status: 500 },
    );
  }
}
