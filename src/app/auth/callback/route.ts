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

      await supabase.from("profiles").upsert(
        {
          id: data.user.id,
          email,
          full_name: metaName,
          phone: metaPhone,
          role: isAdmin ? "admin" : "customer",
        },
        { onConflict: "id" }
      );

      if (isAdmin) {
        return NextResponse.redirect(`${origin}/admin`);
      }

      if (nextPath) {
        return NextResponse.redirect(`${origin}${nextPath}`);
      }

      return NextResponse.redirect(`${origin}/`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_failed`);
}
