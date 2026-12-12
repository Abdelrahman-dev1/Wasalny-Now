import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { SITE_CONFIG } from "@/app/config/site";

function getSafeNextPath(rawNext: string | null): string | null {
  if (!rawNext) return null;
  if (!rawNext.startsWith("/") || rawNext.startsWith("//")) return null;
  return rawNext;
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
      const isAdmin = email === SITE_CONFIG.adminEmail.toLowerCase();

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
        .select("phone, full_name, role")
        .eq("id", data.user.id)
        .maybeSingle();

      const resolvedPhone = existingProfile?.phone || metaPhone || null;
      const resolvedName = existingProfile?.full_name || metaName;
      const resolvedRole = isAdmin
        ? "admin"
        : existingProfile?.role === "admin" || existingProfile?.role === "driver"
          ? existingProfile.role
          : "customer";

      await supabase.from("profiles").upsert(
        {
          id: data.user.id,
          email,
          full_name: resolvedName,
          phone: resolvedPhone,
          role: resolvedRole,
        },
        { onConflict: "id" }
      );

      if (isAdmin) {
        return NextResponse.redirect(`${origin}/admin`);
      }

      // لو الحساب بدون رقم موبايل، حوّله فوراً لخطوة إكمال الرقم الإجبارية
      if (!resolvedPhone) {
        const completePhoneUrl = new URL("/login", origin);
        completePhoneUrl.searchParams.set("step", "complete-phone");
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
