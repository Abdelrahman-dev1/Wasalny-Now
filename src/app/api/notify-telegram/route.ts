import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

interface NotifyTelegramBody {
  rideId: string;
  trackingCode: string;
  villageId: string;
  villageName?: string;
  rideType: "passenger" | "parcel";
  pickupAddress: string;
  pickupLandmark?: string | null;
  dropoffAddress: string;
  offeredPriceEgp: number;
  roundTripWait10?: boolean;
  waitMinutes?: number;
  changeNote?: string | null;
  forOtherName?: string | null;
  forOtherPhone?: string | null;
  origin?: string;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as NotifyTelegramBody;
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceOrAnonKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!botToken || !supabaseUrl || !serviceOrAnonKey) {
      return NextResponse.json(
        {
          ok: false,
          reason:
            "تأكد من ضبط TELEGRAM_BOT_TOKEN وبيانات Supabase في ملف البيئة (.env.local).",
        },
        { status: 400 }
      );
    }

    const supabase = createClient(supabaseUrl, serviceOrAnonKey);
    const { data: village } = await supabase
      .from("villages")
      .select("name, telegram_chat_id, telegram_group_id")
      .eq("id", body.villageId)
      .maybeSingle();

    const rawVillage = village as {
      name?: string;
      telegram_chat_id?: string | null;
      telegram_group_id?: string | null;
    } | null;

    const chatId =
      rawVillage?.telegram_chat_id ||
      rawVillage?.telegram_group_id ||
      process.env.TELEGRAM_DEFAULT_CHAT_ID;

    if (!chatId) {
      return NextResponse.json(
        {
          ok: false,
          reason: "لا يوجد telegram_chat_id مضبوط لهذه القرية في جدول villages.",
        },
        { status: 200 }
      );
    }

    const baseUrl =
      body.origin ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      "http://localhost:3000";
    const orderUrl = `${baseUrl.replace(/\/+$/, "")}/orders/${body.rideId}`;

    const waitLine =
      (body.waitMinutes || 0) > 0
        ? `ذهاب وعودة (انتظار ${body.waitMinutes} دقيقة)`
        : body.roundTripWait10
          ? "ذهاب وعودة (انتظار 10 دقائق)"
          : "ذهاب فقط / بدون انتظار";

    const lines = [
      `طلب جديد على Wasalny-Now (${body.trackingCode})`,
      `القرية: ${rawVillage?.name || body.villageName || "غير محدد"}`,
      `النوع: ${body.rideType === "parcel" ? "أمانة" : "ركاب"}`,
      `من: ${body.pickupAddress}`,
      body.pickupLandmark ? `علامة اللقاء: ${body.pickupLandmark}` : null,
      `إلى: ${body.dropoffAddress}`,
      `السعر المقترح: ${body.offeredPriceEgp} جنيه`,
      `النظام: ${waitLine}`,
      body.changeNote ? `الفكة: ${body.changeNote}` : null,
      body.forOtherName || body.forOtherPhone
        ? `نيابة عن شخص آخر: ${body.forOtherName || ""} ${body.forOtherPhone ? `(${body.forOtherPhone})` : ""
        }`
        : null,
      `رابط القبول والتفاوض المباشر:`,
      orderUrl,
    ].filter(Boolean);

    const tgRes = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: lines.join("\n"),
          disable_web_page_preview: false,
        }),
      }
    );

    const tgJson = await tgRes.json();
    return NextResponse.json({
      ok: Boolean(tgJson?.ok),
      telegram: tgJson,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "خطأ غير متوقع";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
