import { NextResponse } from "next/server";
import { runDriverSubscriptionRemindersCron } from "@/lib/driver-subscription-telegram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(request: Request): boolean {
  const secret = process.env.TG_REMINDER_CRON_SECRET?.trim() || "";
  if (!secret) {
    return process.env.NODE_ENV !== "production";
  }

  const authHeader = request.headers.get("authorization")?.trim() || "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const headerSecret = request.headers.get("x-notify-secret")?.trim() || "";
  const urlSecret = new URL(request.url).searchParams.get("secret")?.trim() || "";

  return bearerToken === secret || headerSecret === secret || urlSecret === secret;
}

async function handleCron(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const force = url.searchParams.get("force") === "1";
    const dryRun = url.searchParams.get("dry_run") === "1";
    const driverId = url.searchParams.get("driver_id")?.trim() || undefined;

    const result = await runDriverSubscriptionRemindersCron({
      force,
      dryRun,
      previewDriverId: driverId,
    });

    return NextResponse.json(result, {
      status: result.ok ? 200 : 500,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("Cron driver-sub-reminders error:", err);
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
