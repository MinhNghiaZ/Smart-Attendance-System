import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Protect all routes under /admin, /lecturer, /student
  const protectedRoutes = ['/admin', '/lecturer', '/student'];
  const isProtectedRoute = protectedRoutes.some(route => pathname.startsWith(route));

  if (isProtectedRoute) {
    const hasAccessToken = request.cookies.has('access_token');
    const hasRefreshToken = request.cookies.has('refresh_token');

    // If both cookies are missing, the user is not authenticated
    if (!hasAccessToken && !hasRefreshToken) {
      const loginUrl = new URL('/login', request.url);
      
      // Keep track of where they wanted to go, so we can redirect them back later (optional)
      // loginUrl.searchParams.set('redirect', pathname);
      
      return NextResponse.redirect(loginUrl);
    }
  }

  // Allow the request to proceed
  return NextResponse.next();
}

// Ensure the middleware only runs for specific paths
export const config = {
  matcher: [
    '/admin/:path*',
    '/lecturer/:path*',
    '/student/:path*'
  ],
};
