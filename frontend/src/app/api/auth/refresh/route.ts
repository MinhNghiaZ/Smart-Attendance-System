import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL =
  process.env.BACKEND_URL ||
  (process.env.NODE_ENV === 'production'
    ? 'http://backend:3001'
    : 'http://localhost:3001');

/**
 * POST /api/auth/refresh
 *
 * Route Handler làm refresh proxy:
 *  - Nhận request từ browser (hoặc từ Middleware server-side)
 *  - Forward cookie `refresh_token` sang backend NestJS /auth/refresh
 *  - Backend trả về cookie `access_token` + `refresh_token` mới
 *  - Route Handler set lại các cookie đó cho browser
 *
 * Pattern này được dùng bởi Next.js Auth.js, Supabase, và nhiều SaaS lớn
 * để tách biệt backend origin với Next.js origin mà vẫn giữ HttpOnly cookie flow.
 */
export async function POST(request: NextRequest) {
  // Lấy toàn bộ cookie string từ request của browser để forward sang backend
  const cookieHeader = request.headers.get('cookie') ?? '';

  let backendRes: Response;
  try {
    backendRes = await fetch(`${BACKEND_URL}/auth/refresh`, {
      method: 'POST',
      headers: {
        cookie: cookieHeader,
        'Content-Type': 'application/json',
      },
    });
  } catch {
    // Backend không thể kết nối (down, đổi IP…)
    return NextResponse.json(
      { message: 'Cannot reach auth service' },
      { status: 503 },
    );
  }

  if (!backendRes.ok) {
    // Refresh token hết hạn hoặc bị thu hồi
    return NextResponse.json(
      { message: 'Refresh token invalid or expired' },
      { status: 401 },
    );
  }

  // Tạo response 200 để trả về cho browser / Middleware
  const nextRes = NextResponse.json({ message: 'Token refreshed' }, { status: 200 });

  // Forward tất cả Set-Cookie header từ backend sang browser
  const setCookieHeaders = backendRes.headers.getSetCookie?.() ?? [];

  if (setCookieHeaders.length === 0) {
    // Fallback cho Node.js cũ không hỗ trợ getSetCookie()
    const rawSetCookie = backendRes.headers.get('set-cookie');
    if (rawSetCookie) {
      nextRes.headers.append('Set-Cookie', rawSetCookie);
    }
  } else {
    for (const cookie of setCookieHeaders) {
      nextRes.headers.append('Set-Cookie', cookie);
    }
  }

  return nextRes;
}
