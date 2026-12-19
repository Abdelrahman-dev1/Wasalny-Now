import { NextResponse } from "next/server";
import { notifyCustomerRideAccepted } from "@/lib/telegramCustomerNotify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const startedAt = Date.now();
  try {
    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      console.error("[notify-accepted] Invalid JSON payload");
      return NextResponse.json(
        { ok: false, error: "Invalid JSON payload" },
        { status: 400 },
      );
    }

    const rideId = typeof body?.rideId === "string" ? body.rideId.trim() : "";
    if (!rideId || rideId.length > 64 || !UUID_REGEX.test(rideId)) {
      console.error("[notify-accepted] Invalid rideId:", body?.rideId);
      return NextResponse.json(
        { ok: false, error: "Valid rideId is required" },
        { status: 400 },
      );
    }

    const payload = {
      rideId,
      driverName:
        typeof body?.driverName === "string" ? body.driverName.trim() : null,
      driverPhone:
        typeof body?.driverPhone === "string" ? body.driverPhone.trim() : null,
      vehicleType:
        typeof body?.vehicleType === "string" ? body.vehicleType.trim() : null,
    };

    console.log("[notify-accepted] Start:", {
      rideId,
      hasDriverName: Boolean(payload.driverName),
      hasDriverPhone: Boolean(payload.driverPhone),
      hasVehicleType: Boolean(payload.vehicleType),
    });

    const result = await notifyCustomerRideAccepted(payload);
    const elapsedMs = Date.now() - startedAt;

    console.log(
      `[notify-accepted] Done (${elapsedMs}ms):`,
      JSON.stringify(result),
    );

    const isOk =
      Boolean(result) &&
      typeof result === "object" &&
      ("ok" in result ? Boolean((result as { ok?: unknown }).ok) : true);

    return NextResponse.json(result, {
      status: isOk ? 200 : 422,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error(
      `[notify-accepted] Unhandled error (${Date.now() - startedAt}ms):`,
      err,
    );
    return NextResponse.json(
      { ok: false, error: "Internal server error" },
      { status: 500 },
    );
  }
}
