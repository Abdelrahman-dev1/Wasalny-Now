import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const BANNED_REDIRECT_PATH = '/track';
// مؤقت لحد ما نحدد مسار/واجهة إكمال الفون من الجزء القادم
const PHONE_FALLBACK_PATH = '/login';

function hasValidPhone(phone: unknown): boolean {
  if (typeof phone !== 'string') return false;
  const digitsOnly = phone.replace(/\D/g, '');
  return digitsOnly.length >= 8;
}

function copyCookies(source: NextResponse, target: NextResponse) {
  source.cookies.getAll().forEach((cookie) => {
    target.cookies.set(cookie);
  });
}

function isPublicPath(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/manifest.json' ||
    pathname === '/favicon.ico' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    pathname.startsWith('/icons/') ||
    pathname.startsWith('/ads') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/auth/callback') ||
    pathname.startsWith('/api')
  );
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    return response;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  // السماح بالمسارات العامة (بما فيها /ads و /login و /auth/callback و /api)
  if (isPublicPath(pathname)) {
    return response;
  }

  // أي مسار تاني يتطلب تسجيل دخول
  if (!user) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = '/login';
    redirectUrl.searchParams.set('next', pathname);
    const redirectResponse = NextResponse.redirect(redirectUrl);
    copyCookies(response, redirectResponse);
    return redirectResponse;
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, is_banned, phone')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    return response;
  }

  const isTrackRoute = pathname.startsWith(BANNED_REDIRECT_PATH);
  const isAdminRoute = pathname.startsWith('/admin');

  // 1. لو المستخدم محظور: يروح على /track فقط (لمنع loop)
  if (profile?.is_banned && !isTrackRoute) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = BANNED_REDIRECT_PATH;
    redirectUrl.searchParams.set('banned', '1');
    const redirectResponse = NextResponse.redirect(redirectUrl);
    copyCookies(response, redirectResponse);
    return redirectResponse;
  }

  // 2. حماية /admin بصلاحية الدور فقط
  if (isAdminRoute) {
    if (profile?.role !== 'admin' || profile?.is_banned) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/login';
      redirectUrl.searchParams.set('unauthorized', '1');
      const redirectResponse = NextResponse.redirect(redirectUrl);
      copyCookies(response, redirectResponse);
      return redirectResponse;
    }
  }

  // 3. فحص رقم الفون الإجباري (مؤقتًا لحد ما نربط واجهة الفون الفعلية)
  if (!profile?.is_banned && !hasValidPhone(profile?.phone)) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = PHONE_FALLBACK_PATH;
    redirectUrl.searchParams.set('phone_required', '1');
    redirectUrl.searchParams.set('next', pathname);
    const redirectResponse = NextResponse.redirect(redirectUrl);
    copyCookies(response, redirectResponse);
    return redirectResponse;
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|css|js|map|json|webmanifest)$).*)',
  ],
};
