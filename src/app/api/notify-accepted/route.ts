import { NextResponse } from "next/server";
import { notifyCustomerRideAccepted } from "@/lib/telegramCustomerNotify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  try {
    const configuredSecret = process.env.INTERNAL_NOTIFY_SECRET?.trim();
    if (configuredSecret) {
      const providedSecret = request.headers.get("x-notify-secret")?.trim() || "";
      if (providedSecret !== configuredSecret) {
        return NextResponse.json(
          { ok: false, error: "Unauthorized" },
          { status: 401 },
        );
      }
    }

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

    const result = await notifyCustomerRideAccepted({
      rideId,
      driverName: typeof body?.driverName === "string" ? body.driverName.trim() : null,
      driverPhone: typeof body?.driverPhone === "string" ? body.driverPhone.trim() : null,
      vehicleType: typeof body?.vehicleType === "string" ? body.vehicleType.trim() : null,
    });

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("notify-accepted route error:", err);
    return NextResponse.json(
      { ok: false, error: "Internal server error" },
      { status: 500 },
    );
  }
}
