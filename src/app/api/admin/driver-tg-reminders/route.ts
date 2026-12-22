import { NextResponse } from "next/server";
import crypto from "crypto";
import {
  getDriverSubAdminSupabase,
  runDriverSubscriptionRemindersCron,
  sendDriverSubTelegramMessage,
} from "@/lib/driver-subscription-telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const supabase = getDriverSubAdminSupabase();
    const url = new URL(request.url);
    const driverId = url.searchParams.get("driver_id")?.trim() || null;

    const [settingsRes, recipientsRes, logsRes, villagesRes, driverRes] = await Promise.all([
      supabase.from("driver_tg_reminder_settings").select("*").limit(1).maybeSingle(),
      supabase.from("driver_tg_recipients").select("*").order("created_at", { ascending: false }),
      supabase
        .from("driver_tg_notification_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(40),
      supabase.from("villages").select("id, name").order("name", { ascending: true }),
      driverId
        ? supabase
          .from("drivers")
          .select("id, village_id, subscription_active, subscription_expires_at, tg_reminder_muted, tg_reminder_snooze_until")
          .eq("id", driverId)
          .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (settingsRes.error || recipientsRes.error || logsRes.error) {
      return NextResponse.json(
        {
          ok: false,
          error:
            settingsRes.error?.message ||
            recipientsRes.error?.message ||
            logsRes.error?.message ||
            "Failed to load reminder data",
        },
        { status: 500 },
      );
    }

    const botUsername = process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "") || "";

    return NextResponse.json({
      ok: true,
      botUsername,
      settings: settingsRes.data,
      recipients: recipientsRes.data ?? [],
      logs: logsRes.data ?? [],
      villages: villagesRes.data ?? [],
      driverState: driverRes.data ?? null,
    });
  } catch (err) {
    console.error("GET driver-tg-reminders error:", err);
    return NextResponse.json({ ok: false, error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = getDriverSubAdminSupabase();
    const body = await request.json();
    const action = String(body?.action || "");

    if (action === "save_settings") {
      const { data: existing } = await supabase
        .from("driver_tg_reminder_settings")
        .select("id")
        .limit(1)
        .maybeSingle();

      const payload = {
        enabled: Boolean(body.settings?.enabled),
        pre_expiry_days: Number(body.settings?.pre_expiry_days ?? 1),
        send_pre_expiry: Boolean(body.settings?.send_pre_expiry),
        send_on_expiry: Boolean(body.settings?.send_on_expiry),
        send_post_expiry: Boolean(body.settings?.send_post_expiry),
        post_expiry_days: Number(body.settings?.post_expiry_days ?? 1),
        notify_partial_payment: Boolean(body.settings?.notify_partial_payment),
        daily_digest: Boolean(body.settings?.daily_digest),
        weekly_digest: Boolean(body.settings?.weekly_digest),
        weekly_digest_day: Number(body.settings?.weekly_digest_day ?? 5),
        send_hour_local: Number(body.settings?.send_hour_local ?? 9),
        quiet_hours_enabled: Boolean(body.settings?.quiet_hours_enabled),
        quiet_start_hour: Number(body.settings?.quiet_start_hour ?? 23),
        quiet_end_hour: Number(body.settings?.quiet_end_hour ?? 7),
        auto_deactivate_enabled: Boolean(body.settings?.auto_deactivate_enabled),
        grace_days_after_expiry: Number(body.settings?.grace_days_after_expiry ?? 2),
        audit_alerts_enabled: Boolean(body.settings?.audit_alerts_enabled),
        audit_large_payment_egp: Number(body.settings?.audit_large_payment_egp ?? 500),
        updated_at: new Date().toISOString(),
      };

      const { data, error } = existing?.id
        ? await supabase
          .from("driver_tg_reminder_settings")
          .update(payload)
          .eq("id", existing.id)
          .select("*")
          .single()
        : await supabase.from("driver_tg_reminder_settings").insert(payload).select("*").single();

      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true, settings: data });
    }

    if (action === "upsert_recipient") {
      const r = body.recipient || {};
      const token =
        r.id
          ? r.connect_token || null
          : crypto.randomBytes(12).toString("hex");

      const payload = {
        label: String(r.label || "أدمن").trim(),
        role_note: r.role_note ? String(r.role_note).trim() : null,
        chat_id: r.chat_id ? String(r.chat_id).trim() : null,
        is_active: r.is_active !== false,
        link_mode: r.link_mode === "bot_start" ? "bot_start" : "manual",
        connect_token: token,
        connect_expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        village_scope: r.village_scope === "selected" ? "selected" : "all",
        allowed_village_ids: Array.isArray(r.allowed_village_ids) ? r.allowed_village_ids : [],
        notify_pre_expiry: r.notify_pre_expiry !== false,
        notify_expired: r.notify_expired !== false,
        notify_partial: r.notify_partial !== false,
        notify_digests: r.notify_digests !== false,
        notify_audit: r.notify_audit !== false,
        updated_at: new Date().toISOString(),
      };

      const { data, error } = r.id
        ? await supabase
          .from("driver_tg_recipients")
          .update(payload)
          .eq("id", r.id)
          .select("*")
          .single()
        : await supabase.from("driver_tg_recipients").insert(payload).select("*").single();

      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true, recipient: data });
    }

    if (action === "delete_recipient") {
      const id = String(body.id || "");
      const { error } = await supabase.from("driver_tg_recipients").delete().eq("id", id);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    if (action === "test_recipient") {
      const id = String(body.id || "");
      const { data: rec } = await supabase
        .from("driver_tg_recipients")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (!rec?.chat_id) {
        return NextResponse.json({ ok: false, error: "Recipient has no chat_id" }, { status: 400 });
      }

      const sent = await sendDriverSubTelegramMessage({
        chatId: rec.chat_id,
        text: `✅ <b>اختبار تذكير اشتراكات السائقين ناجح!</b>\nتم الربط مع: <b>${rec.label}</b>`,
      });

      await supabase
        .from("driver_tg_recipients")
        .update({
          last_test_at: new Date().toISOString(),
          last_error: sent.ok ? null : sent.error || "Failed",
        })
        .eq("id", rec.id);

      await supabase.from("driver_tg_notification_logs").insert({
        dedupe_key: `test:${rec.id}:${Date.now()}`,
        event_type: "test",
        recipient_id: rec.id,
        chat_id: rec.chat_id,
        payload_preview: `Test message to ${rec.label}`,
        status: sent.ok ? "sent" : "failed",
        error_message: sent.ok ? null : sent.error || "Failed",
        sent_at: sent.ok ? new Date().toISOString() : null,
      });

      return NextResponse.json({ ok: sent.ok, error: sent.error });
    }

    if (action === "dry_run") {
      const driverId = String(body.driver_id || "").trim() || undefined;
      const result = await runDriverSubscriptionRemindersCron({
        dryRun: true,
        force: true,
        previewDriverId: driverId,
      });
      return NextResponse.json(result);
    }

    if (action === "driver_reminder_flags") {
      const driverId = String(body.driver_id || "");
      const updates: Record<string, unknown> = {};
      if (typeof body.tg_reminder_muted === "boolean") {
        updates.tg_reminder_muted = body.tg_reminder_muted;
      }
      if (body.snooze_days) {
        updates.tg_reminder_snooze_until = new Date(
          Date.now() + Number(body.snooze_days) * 24 * 60 * 60 * 1000,
        ).toISOString();
      }
      if (body.clear_snooze) {
        updates.tg_reminder_snooze_until = null;
      }

      const { error } = await supabase.from("drivers").update(updates).eq("id", driverId);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: "Unknown action" }, { status: 400 });
  } catch (err) {
    console.error("POST driver-tg-reminders error:", err);
    return NextResponse.json({ ok: false, error: "Internal server error" }, { status: 500 });
  }
}
