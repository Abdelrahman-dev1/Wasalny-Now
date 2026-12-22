import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

function getSafeNextPath(rawNext: string | null): string | null {
  if (!rawNext) return null;
  if (!rawNext.startsWith("/") || rawNext.startsWith("//")) return null;
  return rawNext;
}

function hasValidPhone(phone: string | null | undefined): boolean {
  if (!phone) return false;
  return phone.replace(/\D/g, "").length >= 8;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextPath = getSafeNextPath(searchParams.get("next"));

  if (code) {
    const supabase = await createServerSupabase();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data.user) {
      const email = (data.user.email || "").toLowerCase();

      const metaName =
        (data.user.user_metadata?.full_name as string | undefined) ||
        (data.user.user_metadata?.name as string | undefined) ||
        email.split("@")[0] ||
        "User";

      const metaPhone =
        (data.user.user_metadata?.phone as string | undefined) || null;

      // قراءة البروفايل الحالي أولاً للحفاظ على رقم الهاتف والدور إن وُجدا
      const { data: existingProfile } = await supabase
        .from("profiles")
        .select("phone, full_name, role, is_banned")
        .eq("id", data.user.id)
        .maybeSingle();

      const resolvedPhone = hasValidPhone(existingProfile?.phone)
        ? existingProfile?.phone || null
        : hasValidPhone(metaPhone)
          ? metaPhone
          : null;

      const resolvedName = existingProfile?.full_name || metaName;
      const resolvedRole =
        existingProfile?.role === "admin" || existingProfile?.role === "driver"
          ? existingProfile.role
          : "customer";

      const { error: upsertError } = await supabase.from("profiles").upsert(
        {
          id: data.user.id,
          email,
          full_name: resolvedName,
          phone: resolvedPhone,
          role: resolvedRole,
        },
        { onConflict: "id" }
      );

      if (upsertError) {
        return NextResponse.redirect(`${origin}/login?error=profile_sync_failed`);
      }

      if (existingProfile?.is_banned) {
        return NextResponse.redirect(`${origin}/track?banned=1`);
      }

      if (resolvedRole === "admin") {
        return NextResponse.redirect(`${origin}/admin`);
      }

      // لو الحساب بدون رقم موبايل صالح، حوّله فوراً لخطوة إكمال الرقم الإجبارية
      if (!hasValidPhone(resolvedPhone)) {
        const completePhoneUrl = new URL("/login", origin);
        completePhoneUrl.searchParams.set("step", "complete-phone");
        completePhoneUrl.searchParams.set("phone_required", "1");
        if (nextPath && nextPath !== "/") {
          completePhoneUrl.searchParams.set("next", nextPath);
        }
        return NextResponse.redirect(completePhoneUrl.toString());
      }

      if (nextPath) {
        return NextResponse.redirect(`${origin}${nextPath}`);
      }

      return NextResponse.redirect(`${origin}/`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}
