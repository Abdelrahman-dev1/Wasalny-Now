import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { rideId?: string };
    const rideId = body.rideId?.trim();

    if (!rideId) {
      return NextResponse.json({ ok: false, error: "Missing rideId" }, { status: 400 });
    }

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      return NextResponse.json({ ok: true, skipped: "TELEGRAM_BOT_TOKEN not set" });
    }

    const supabase = await createServerSupabase();
    const { data: ride, error } = await supabase
      .from("rides")
      .select(
        `
        id, tracking_code, ride_type, pickup_address, dropoff_address,
        offered_price_egp, round_trip_wait10, change_note,
        villages:village_id ( name, telegram_chat_id )
      `
      )
      .eq("id", rideId)
      .maybeSingle();

    if (error || !ride) {
      return NextResponse.json({ ok: false, error: "Ride not found" }, { status: 404 });
    }

    const villageObj = Array.isArray(ride.villages) ? ride.villages[0] : ride.villages;
    const chatId = villageObj?.telegram_chat_id?.trim();
    const villageName = villageObj?.name || "القرية";

    if (!chatId) {
      return NextResponse.json({ ok: true, skipped: "Village telegram_chat_id not configured" });
    }

    const origin =
      request.headers.get("origin") ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      "http://localhost:3000";

    const rideUrl = `${origin}/orders/${ride.id}`;
    const typeLabel = ride.ride_type === "parcel" ? "أمانة / طلبات" : "توصيل ركاب";
    const roundTripText = ride.round_trip_wait10 ? " • ذهاب وعودة (10 د)" : "";

    const message = [
      `طلب جديد في قرية: *${escapeTelegramText(villageName)}*`,
      `الكود: \`${escapeTelegramText(ride.tracking_code)}\` • النوع: *${escapeTelegramText(typeLabel)}*${escapeTelegramText(roundTripText)}`,
      `من: *${escapeTelegramText(ride.pickup_address)}*`,
      `إلى: *${escapeTelegramText(ride.dropoff_address)}*`,
      `السعر المقترح: *${ride.offered_price_egp} جنيه*`,
      `[فتح الطلب وقبوله أو التفاوض](${rideUrl})`,
    ].join("\n");

    const tgResponse = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: message,
          parse_mode: "Markdown",
          disable_web_page_preview: false,
        }),
      }
    );

    if (!tgResponse.ok) {
      return NextResponse.json(
        { ok: false, error: "Telegram API rejected message" },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Internal dispatch error" }, { status: 500 });
  }
}

function escapeTelegramText(input: string): string {
  return input.replace(/([_*`\[])/g, "\\$1");
}
