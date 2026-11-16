import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getRoleFromToken, getDashboardPath } from './lib/utils/auth-redirect';

/**
 * Next.js Proxy / Middleware — Smart Auth & Role Guard
 *
 * 1. Root route (/):
 *    - Nếu đã đăng nhập: chuyển hướng 307 sang dashboard của role.
 *    - Nếu chưa đăng nhập: chuyển hướng 307 về /login.
 * 2. Login route (/login):
 *    - Nếu đã đăng nhập: chuyển hướng 307 sang dashboard của role.
 *    - Nếu chưa đăng nhập: cho phép truy cập.
 * 3. Protected routes (/admin, /lecturer, /student):
 *    - Thiếu cả 2 token: chuyển hướng về /login?redirect=...
 *    - Đã đăng nhập nhưng truy cập route của role khác: chuyển hướng về đúng dashboard của mình.
 *    - Hợp lệ: cho phép truy cập.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const accessToken = request.cookies.get('access_token')?.value;
  const role = getRoleFromToken(accessToken);

  // 1. Xử lý trang chủ (/)
  if (pathname === '/') {
    if (role) {
      return NextResponse.redirect(new URL(getDashboardPath(role), request.url));
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // 2. Xử lý trang đăng nhập (/login)
  if (pathname === '/login') {
    if (role) {
      return NextResponse.redirect(new URL(getDashboardPath(role), request.url));
    }
    return NextResponse.next();
  }

  // 3. Xử lý các route được bảo vệ
  const protectedPrefixes = ['/admin', '/lecturer', '/student'];
  const matchedPrefix = protectedPrefixes.find((prefix) => pathname.startsWith(prefix));

  if (!matchedPrefix) {
    return NextResponse.next();
  }

  const hasAccessToken = request.cookies.has('access_token');
  const hasRefreshToken = request.cookies.has('refresh_token');

  // Chưa đăng nhập (không có token nào)
  if (!hasAccessToken && !hasRefreshToken) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Đã có role hợp lệ: kiểm tra xem role có khớp với prefix route không
  if (role) {
    const expectedPrefix = `/${role}`;
    if (!pathname.startsWith(expectedPrefix)) {
      return NextResponse.redirect(new URL(getDashboardPath(role), request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/',
    '/login',
    '/admin/:path*',
    '/lecturer/:path*',
    '/student/:path*',
  ],
};

export { proxy as middleware };
