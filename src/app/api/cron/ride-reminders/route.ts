import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { notifyCustomerRideReminder } from "@/lib/telegramCustomerNotify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

function isAuthorized(request: Request): boolean {
  const secret = process.env.TG_REMINDER_CRON_SECRET?.trim() || "";

  // في الإنتاج: نرفض أي طلب لو المتغير غير مضبوط
  if (!secret) {
    return process.env.NODE_ENV !== "production";
  }

  const authHeader = request.headers.get("authorization")?.trim() || "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const headerSecret = request.headers.get("x-notify-secret")?.trim() || "";
  const urlSecret =
    new URL(request.url).searchParams.get("secret")?.trim() || "";

  return (
    bearerToken === secret ||
    headerSecret === secret ||
    urlSecret === secret
  );
}


async function handleCron(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  try {
    const supabase = getAdminSupabase();
    const now = Date.now();
    // نافذة الفحص: من 15 دقيقة ماضية حتى 60 دقيقة قادمة (مطابقة لنافذة notifyCustomerRideReminder)
    const minIso = new Date(now - 15 * 60 * 1000).toISOString();
    const maxIso = new Date(now + 60 * 60 * 1000).toISOString();

    const { data: rides, error } = await supabase
      .from("rides")
      .select("id")
      .in("status", ["open", "accepted"])
      .not("scheduled_for", "is", null)
      .gte("scheduled_for", minIso)
      .lte("scheduled_for", maxIso)
      .is("customer_tg_reminder_sent_at", null)
      .order("scheduled_for", { ascending: true })
      .limit(25);

    if (error) {
      console.error("Cron ride-reminders query error:", error.message);
      return NextResponse.json(
        { ok: false, error: "Database query failed" },
        { status: 500 },
      );
    }

    const candidates = rides ?? [];
    const results: Array<{ id: string; ok: boolean; skipped?: boolean; reason?: string }> = [];

    for (const ride of candidates) {
      const res = await notifyCustomerRideReminder(ride.id);
      results.push({ id: ride.id, ...res });
    }

    return NextResponse.json(
      {
        ok: true,
        checkedCount: candidates.length,
        results,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (err) {
    console.error("Cron ride-reminders error:", err);
    return NextResponse.json(
      { ok: false, error: "Internal server error" },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}
