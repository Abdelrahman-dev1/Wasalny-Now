import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { sendDriverSubAuditAlert } from "@/lib/driver-subscription-telegram";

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

async function answerCallbackQuery(
  botToken: string,
  callbackQueryId: string,
  text: string,
) {
  await fetch(`https://api.telegram.org/bot${botToken}/answerCallbackQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      callback_query_id: callbackQueryId,
      text,
      show_alert: false,
    }),
  }).catch(() => { });
}

export async function POST(request: Request) {
  try {
    const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
    if (!botToken) {
      console.error("Telegram webhook missing TELEGRAM_BOT_TOKEN");
      return NextResponse.json({ ok: true });
    }

    const update = await request.json();

    // 1) أزرار التحكم التفاعلية لتذكيرات اشتراكات السائقين (منفصلة تمامًا)
    const callbackQuery = update?.callback_query;
    if (callbackQuery?.data && callbackQuery?.message?.chat?.id) {
      const cbId = String(callbackQuery.id);
      const cbData = String(callbackQuery.data);
      const cbChatId = String(callbackQuery.message.chat.id);
      const actorUsername = callbackQuery.from?.username
        ? `@${callbackQuery.from.username}`
        : callbackQuery.from?.first_name || "أدمن تيليجرام";

      if (
        cbData.startsWith("dsub_deact:") ||
        cbData.startsWith("dsub_snooze2:") ||
        cbData.startsWith("dsub_renew30:")
      ) {
        const [action, driverId] = cbData.split(":");
        const supabase = getAdminSupabase();

        const { data: driverRow } = await supabase
          .from("drivers")
          .select("id, subscription_plan_days, subscription_expires_at, profiles(full_name)")
          .eq("id", driverId)
          .maybeSingle();

        const profileObj = Array.isArray(driverRow?.profiles)
          ? driverRow?.profiles[0]
          : driverRow?.profiles;
        const driverName = profileObj?.full_name || "سائق";

        if (!driverRow) {
          await answerCallbackQuery(botToken, cbId, "السائق غير موجود");
          return NextResponse.json({ ok: true });
        }

        if (action === "dsub_deact") {
          await supabase
            .from("drivers")
            .update({ subscription_active: false, is_available: false })
            .eq("id", driverId);

          await answerCallbackQuery(botToken, cbId, "تم إيقاف تنشيط السائق");
          await sendTelegramReply(
            botToken,
            cbChatId,
            `⏸ <b>تم إيقاف تنشيط السائق:</b> ${driverName} (بواسطة ${actorUsername})`,
          );
          await sendDriverSubAuditAlert({
            actionLabel: "إيقاف تنشيط من تيليجرام",
            driverId,
            driverName,
            actorName: actorUsername,
            details: "تم إيقاف اشتراك السائق وإتاحته عبر زر تيليجرام",
          });
          return NextResponse.json({ ok: true });
        }

        if (action === "dsub_snooze2") {
          const snoozeUntil = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
          await supabase
            .from("drivers")
            .update({ tg_reminder_snooze_until: snoozeUntil })
            .eq("id", driverId);

          await answerCallbackQuery(botToken, cbId, "تم تأجيل التذكير يومين");
          await sendTelegramReply(
            botToken,
            cbChatId,
            `⏳ <b>تم تأجيل تذكير السائق:</b> ${driverName} لمدة يومين.`,
          );
          return NextResponse.json({ ok: true });
        }

        if (action === "dsub_renew30") {
          const planDays = Number(driverRow.subscription_plan_days || 30);
          const baseDate =
            driverRow.subscription_expires_at &&
              new Date(driverRow.subscription_expires_at).getTime() > Date.now()
              ? new Date(driverRow.subscription_expires_at)
              : new Date();
          const nextExpiry = new Date(
            baseDate.getTime() + planDays * 24 * 60 * 60 * 1000,
          ).toISOString();

          await supabase
            .from("drivers")
            .update({
              subscription_active: true,
              subscription_expires_at: nextExpiry,
              tg_reminder_snooze_until: null,
            })
            .eq("id", driverId);

          await answerCallbackQuery(botToken, cbId, `تم التجديد ${planDays} يوم`);
          await sendTelegramReply(
            botToken,
            cbChatId,
            `✅ <b>تم تجديد اشتراك السائق:</b> ${driverName} لمدة ${planDays} يوم حتى ${new Date(nextExpiry).toLocaleDateString("ar-EG")}.`,
          );
          await sendDriverSubAuditAlert({
            actionLabel: "تجديد سريع من تيليجرام",
            driverId,
            driverName,
            actorName: actorUsername,
            details: `تم التجديد ${planDays} يوم حتى ${new Date(nextExpiry).toLocaleDateString("ar-EG")}`,
          });
          return NextResponse.json({ ok: true });
        }
      }

      return NextResponse.json({ ok: true });
    }

    // 2) رسائل /start (العملاء + ربط الأدمن لاشتراكات السائقين)
    const message = update?.message;
    const text = String(message?.text || "").trim();
    const chatId = message?.chat?.id;
    const username = message?.from?.username ? String(message.from.username) : null;

    if (!chatId || !text.startsWith("/start")) {
      return NextResponse.json({ ok: true });
    }

    const payload = text.replace(/^\/start\s*/i, "").trim();

    if (payload.startsWith("adminsub_")) {
      const token = payload.slice("adminsub_".length).trim();
      if (token) {
        const supabase = getAdminSupabase();
        const { data: recipient } = await supabase
          .from("driver_tg_recipients")
          .select("id, label, connect_expires_at")
          .eq("connect_token", token)
          .maybeSingle();

        const notExpired =
          !recipient?.connect_expires_at ||
          new Date(recipient.connect_expires_at).getTime() > Date.now();

        if (recipient && notExpired) {
          const { error: recErr } = await supabase
            .from("driver_tg_recipients")
            .update({
              chat_id: String(chatId),
              telegram_username: username,
              linked_at: new Date().toISOString(),
              is_active: true,
              last_error: null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", recipient.id);

          if (!recErr) {
            await sendTelegramReply(
              botToken,
              chatId,
              `✅ <b>تم ربط حسابك كأدمن لتذكيرات اشتراكات السائقين!</b>\nالاسم: <b>${recipient.label}</b>\nChat ID: <code>${chatId}</code>`,
            );
            return NextResponse.json({ ok: true });
          }
        }
      }

      await sendTelegramReply(
        botToken,
        chatId,
        "⚠️ رابط ربط الأدمن غير صالح أو منتهي. أنشئ رابط ربط جديد من لوحة الأدمن.",
      );
      return NextResponse.json({ ok: true });
    }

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
