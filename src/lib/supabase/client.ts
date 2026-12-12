"use client";

import { createBrowserClient } from "@supabase/ssr";

function getSupabaseBrowserConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY
  )?.trim();

  if (!url || !key) {
    throw new Error(
      "Missing Supabase environment variables: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) in .env.local and restart the dev server."
    );
  }

  return { url, key };
}

export function createClient() {
  const { url, key } = getSupabaseBrowserConfig();

  // استخدام الإعداد الافتراضي لـ @supabase/ssr يحافظ على مزامنة الكوكيز
  // مع Next.js App Router وMiddleware أثناء التنقل بين الصفحات
  return createBrowserClient(url, key);
}
