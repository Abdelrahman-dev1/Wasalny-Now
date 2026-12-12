import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { notifyCustomerRideReminder } from "@/lib/telegramCustomerNotify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceKey) {
    throw new Error("Missing Supabase environment variables");
  }

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function getAuthenticatedUserId(): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    return null;
  }

  const cookieStore = await cookies();

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll() {
        // قراءة الكوكيز فقط داخل Route Handler للتذكير
      },
    },
  });

  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user?.id) {
    return null;
  }

  return data.user.id;
}

export async function POST(request: Request) {
  try {
    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { ok: false, error: "Invalid JSON payload" },
        { status: 400 },
      );
    }

    const rideId = typeof body?.rideId === "string" ? body.rideId.trim() : "";
    if (!rideId || rideId.length > 64 || !UUID_REGEX.test(rideId)) {
      return NextResponse.json(
        { ok: false, error: "Valid rideId is required" },
        { status: 400 },
      );
    }

    const configuredSecret = process.env.INTERNAL_NOTIFY_SECRET?.trim() || "";
    const providedSecret = request.headers.get("x-notify-secret")?.trim() || "";
    const hasValidInternalSecret =
      Boolean(configuredSecret) && providedSecret === configuredSecret;

    if (!hasValidInternalSecret) {
      const currentUserId = await getAuthenticatedUserId();
      if (!currentUserId) {
        return NextResponse.json(
          { ok: false, error: "Unauthorized" },
          { status: 401 },
        );
      }

      const adminSupabase = getAdminClient();
      const { data: rideOwner, error: ownerErr } = await adminSupabase
        .from("rides")
        .select("id, customer_id")
        .eq("id", rideId)
        .maybeSingle();

      if (ownerErr || !rideOwner) {
        return NextResponse.json(
          { ok: false, error: "Ride not found" },
          { status: 404 },
        );
      }

      if (rideOwner.customer_id !== currentUserId) {
        return NextResponse.json(
          { ok: false, error: "Forbidden" },
          { status: 403 },
        );
      }
    }

    const result = await notifyCustomerRideReminder(rideId);

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("notify-reminder route error:", err);
    return NextResponse.json(
      { ok: false, error: "Internal server error" },
      { status: 500 },
    );
  }
}
