import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { SITE_CONFIG } from './app/config/site';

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

  // 1. حماية مسارات الأدمن (/admin/...)
  if (pathname.startsWith('/admin')) {
    if (!user) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/login';
      redirectUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(redirectUrl);
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, is_banned')
      .eq('id', user.id)
      .maybeSingle();

    const emailMatch =
      (user.email || '').toLowerCase() ===
      SITE_CONFIG.adminEmail.toLowerCase();
    const isAdminRole = profile?.role === 'admin' || emailMatch;

    if (!isAdminRole || profile?.is_banned) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/login';
      redirectUrl.searchParams.set('unauthorized', '1');
      return NextResponse.redirect(redirectUrl);
    }

    return response;
  }

  // 2. حماية مسارات الطلبات والسائق ولوحة الشرف (/order, /driver, /leaderboard)
  const isProtectedCustomerRoute =
    pathname.startsWith('/order') ||
    pathname.startsWith('/driver') ||
    pathname.startsWith('/leaderboard');

  if (isProtectedCustomerRoute) {
    if (!user) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/login';
      redirectUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(redirectUrl);
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('is_banned')
      .eq('id', user.id)
      .maybeSingle();

    // إذا كان العميل محظوراً: نحوّله فوراً إلى بروفايله (/track) حيث يظهر له سبب الحظر وزر واتساب الإدارة
    if (profile?.is_banned) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/track';
      redirectUrl.searchParams.set('banned', '1');
      return NextResponse.redirect(redirectUrl);
    }
  }

  return response;
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/driver/:path*',
    '/order/:path*',
    '/leaderboard/:path*',
  ],
};
