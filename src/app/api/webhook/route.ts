import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function sendTelegramReply(
  botToken: string,
  chatId: number | string,
  text: string,
) {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    console.error("Telegram sendMessage failed:", res.status, errBody);
  }
}

export async function POST(request: Request) {
  try {
    const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
    if (!botToken) {
      console.error("Telegram webhook missing TELEGRAM_BOT_TOKEN");
      return NextResponse.json({ ok: true });
    }

    const update = await request.json();
    const message = update?.message;
    const text = String(message?.text || "").trim();
    const chatId = message?.chat?.id;
    const username = message?.from?.username ? String(message.from.username) : null;

    if (!chatId || !text.startsWith("/start")) {
      return NextResponse.json({ ok: true });
    }

    const payload = text.replace(/^\/start\s*/i, "").trim();

    if (payload.startsWith("profile_")) {
      const rest = payload.slice("profile_".length);
      const lastUnderscore = rest.lastIndexOf("_");
      const userId =
        lastUnderscore > 0 ? rest.slice(0, lastUnderscore).trim() : rest.trim();
      const token =
        lastUnderscore > 0 ? rest.slice(lastUnderscore + 1).trim() : "";

      if (userId) {
        const supabase = getAdminSupabase();

        const { data: profile, error: fetchErr } = await supabase
          .from("profiles")
          .select("id, telegram_connect_token")
          .eq("id", userId)
          .maybeSingle();

        if (fetchErr) {
          console.error("Telegram webhook profile fetch error:", fetchErr.message);
        }

        const tokenMatches =
          Boolean(profile) &&
          (!profile?.telegram_connect_token ||
            profile.telegram_connect_token === token);

        if (profile && tokenMatches) {
          const { error: updateErr } = await supabase
            .from("profiles")
            .update({
              telegram_chat_id: String(chatId),
              telegram_username: username,
              telegram_linked_at: new Date().toISOString(),
              telegram_connect_token: null,
            })
            .eq("id", userId);

          if (!updateErr) {
            await sendTelegramReply(
              botToken,
              chatId,
              "✅ <b>تم ربط حسابك على Wasalny-Now بنجاح!</b>\nستصلك هنا إشعارات قبول طلباتك والتذكيرات المهمة مباشرة.",
            );
            return NextResponse.json({ ok: true });
          }

          console.error("Telegram webhook profile update error:", updateErr.message);
        }
      }

      await sendTelegramReply(
        botToken,
        chatId,
        "⚠️ تعذّر التحقق من رابط الربط. افتح حسابك في الموقع واضغط على <b>ربط تليجرام</b> من جديد.",
      );
      return NextResponse.json({ ok: true });
    }

    await sendTelegramReply(
      botToken,
      chatId,
      "أهلاً بك في <b>Wasalny-Now</b>. لربط حسابك واستقبال إشعارات طلباتك الخاصة، اضغط على زر <b>ربط تليجرام</b> داخل حسابك على الموقع.",
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Telegram webhook error:", err);
    return NextResponse.json({ ok: true });
  }
}
