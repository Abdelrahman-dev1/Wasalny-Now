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

function getSafeNextPath(request: NextRequest): string {
  const raw = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  if (!raw.startsWith('/') || raw.startsWith('//')) {
    return '/';
  }
  // منع أي محاولة لحقن بروتوكول أو مسارات خارجية
  if (raw.includes('://') || raw.includes('\\')) {
    return '/';
  }
  return raw;
}

function buildRedirect(
  request: NextRequest,
  sourceResponse: NextResponse,
  targetPathname: string,
  params?: Record<string, string>,
): NextResponse {
  const redirectUrl = new URL(targetPathname, request.url);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      redirectUrl.searchParams.set(key, value);
    }
  }
  const redirectResponse = NextResponse.redirect(redirectUrl);
  sourceResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });
  return redirectResponse;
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

  const safeNext = getSafeNextPath(request);

  // أي مسار تاني يتطلب تسجيل دخول
  if (!user) {
    return buildRedirect(request, response, '/login', {
      next: safeNext,
    });
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, is_banned, phone')
    .eq('id', user.id)
    .maybeSingle();

  const isTrackRoute = pathname.startsWith(BANNED_REDIRECT_PATH);
  const isAdminRoute = pathname.startsWith('/admin');

  if (profileError) {
    if (isAdminRoute) {
      return buildRedirect(request, response, '/login', {
        unauthorized: '1',
      });
    }
    return response;
  }

  // 1. لو المستخدم محظور: يروح على /track فقط (لمنع loop)
  if (profile?.is_banned && !isTrackRoute) {
    return buildRedirect(request, response, BANNED_REDIRECT_PATH, {
      banned: '1',
    });
  }

  // 2. حماية /admin بصلاحية الدور فقط
  if (isAdminRoute) {
    if (profile?.role !== 'admin' || profile?.is_banned) {
      return buildRedirect(request, response, '/login', {
        unauthorized: '1',
      });
    }
  }

  // 3. فحص رقم الفون الإجباري (مؤقتًا لحد ما نربط واجهة الفون الفعلية)
  if (!profile?.is_banned && !hasValidPhone(profile?.phone)) {
    return buildRedirect(request, response, PHONE_FALLBACK_PATH, {
      phone_required: '1',
      next: safeNext,
    });
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.json|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|css|js|map|json|webmanifest)$).*)',
  ],
};
