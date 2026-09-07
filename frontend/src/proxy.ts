import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Next.js Middleware — Smart Auth Guard
 *
 * Kiểm tra quyền truy cập các route được bảo vệ (/admin, /lecturer, /student).
 * - Nếu có access_token hoặc refresh_token: cho phép truy cập.
 *   (Nếu access_token hết hạn, client-side api-client sẽ tự động silent refresh).
 * - Nếu thiếu cả hai: chuyển hướng về /login?redirect=...
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const protectedRoutes = ['/admin', '/lecturer', '/student'];
  const isProtectedRoute = protectedRoutes.some(route => pathname.startsWith(route));

  if (!isProtectedRoute) {
    return NextResponse.next();
  }

  const hasAccessToken = request.cookies.has('access_token');
  const hasRefreshToken = request.cookies.has('refresh_token');

  // Chưa đăng nhập (không có bất kỳ token nào)
  if (!hasAccessToken && !hasRefreshToken) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/lecturer/:path*',
    '/student/:path*'
  ],
};

export { proxy as middleware };

